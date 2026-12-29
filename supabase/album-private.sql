-- One-time opt-in for the existing album, run only in the project's SQL editor.
-- First verify backups, the two confirmed accounts, and the photos/videos buckets.
-- Make both buckets private in Storage. Never change storage records directly.
-- In the same SQL editor session set yr.member_ids to two comma-separated
-- Supabase Auth UUIDs with set_config(..., false). Never commit real IDs here.
begin;

create schema yr_private;
revoke all on schema yr_private from public, anon, authenticated;
create table yr_private.members (id uuid primary key);

do $$
declare
  ids uuid[] := string_to_array(current_setting('yr.member_ids',true), ',')::uuid[];
begin
  if coalesce(cardinality(ids),0) <> 2 or ids[1] = ids[2] then
    raise exception 'Two distinct account IDs are required';
  end if;
  insert into yr_private.members (id)
    select id from auth.users where id = any(ids) and email_confirmed_at is not null;
  if (select count(*) from yr_private.members) <> 2 then
    raise exception 'Both accounts must be confirmed';
  end if;
  if not (select relrowsecurity from pg_catalog.pg_class where oid = 'storage.objects'::regclass) then
    raise exception 'Storage must enforce row level security';
  end if;
  if (select count(*) from storage.buckets where id in ('photos','videos') and public is false) <> 2 then
    raise exception 'Check both buckets in Storage and make them private first';
  end if;
end $$;

create function public.yr_album_access() returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when auth.uid() is null then 'login'
    when exists (select 1 from yr_private.members where id = auth.uid()) then 'member'
    else 'denied' end;
$$;
revoke all on function public.yr_album_access() from public;
grant execute on function public.yr_album_access() to anon, authenticated;

create table public.yr_stories (
  slug text primary key check (slug in ('letter','reasons')),
  content jsonb not null
);
alter table public.gallery_photos add column archived_at timestamptz;
alter table public.theater_videos add column archived_at timestamptz;

-- Restrictive policies still apply when a pre-existing permissive policy allows everyone.
do $$
declare t text;
begin
  foreach t in array array['gallery_photos','theater_videos','coupon_claims','yr_stories'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy yr_members on public.%I as restrictive for all to anon, authenticated
      using ((select public.yr_album_access()) = ''member'')
      with check ((select public.yr_album_access()) = ''member'')',t);
    execute format('create policy yr_read on public.%I for select to authenticated using (true)',t);
    if t <> 'yr_stories' then
      execute format('create policy yr_add on public.%I for insert to authenticated with check (true)',t);
    end if;
    if t in ('gallery_photos','theater_videos') then
      execute format('grant update(archived_at) on public.%I to authenticated',t);
      execute format('create policy yr_archive on public.%I for update to authenticated using (true) with check (true)',t);
    end if;
  end loop;
end $$;

grant insert (src,title,caption) on public.gallery_photos to authenticated;
grant insert (src,name,caption) on public.theater_videos to authenticated;
grant insert (coupon_idx) on public.coupon_claims to authenticated;

create policy yr_media_members on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id not in ('photos','videos') or (select public.yr_album_access()) = 'member')
  with check (bucket_id not in ('photos','videos') or (select public.yr_album_access()) = 'member');
create policy yr_media_read on storage.objects for select to authenticated
  using (bucket_id in ('photos','videos'));
create policy yr_media_add on storage.objects for insert to authenticated
  with check (bucket_id in ('photos','videos'));
create policy yr_media_no_overwrite on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id not in ('photos','videos')) with check (bucket_id not in ('photos','videos'));
create policy yr_media_no_delete on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id not in ('photos','videos'));

-- Serialize simultaneous claims for the same coupon without modifying old rows.
create function yr_private.check_claim() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if new.coupon_idx is null or new.coupon_idx not between 0 and 5 then
    raise exception 'Unknown coupon';
  end if;
  perform pg_advisory_xact_lock(23032025, new.coupon_idx::integer);
  new.claimed_at := clock_timestamp();
  if exists (select from public.coupon_claims
    where coupon_idx = new.coupon_idx and claimed_at > new.claimed_at - interval '720 hours') then
    raise exception 'Coupon temporarily unavailable';
  end if;
  return new;
end $$;
create trigger yr_claim_cooldown before insert on public.coupon_claims
  for each row execute function yr_private.check_claim();
notify pgrst, 'reload schema';
commit;
