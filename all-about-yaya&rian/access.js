// Existing public browser configuration. Authorization belongs to Supabase RLS.
window.Album = (() => {
  'use strict';
  const project = 'https://urznpphqbdmwgnbhrzdi.supabase.co';
  const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVyem5wcGhxYmRtd2duYmhyemRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY5NjczNTYsImV4cCI6MjA5MjU0MzM1Nn0.0kymrIh-8qrl68bDtZqjkI7Ke5mQLrH280zWfzF6UQ8';
  const client = window.supabase?.createClient(project, anonKey, {
    auth: {storageKey:'yr.album.auth', detectSessionInUrl:false}
  });
  const main = document.querySelector('main');
  const gate = document.createElement('section');
  gate.className = 'album-gate';
  gate.setAttribute('aria-live', 'polite');
  main.before(gate);
  main.hidden = true;
  let restricted = false;
  const back = document.createElement('a');
  back.href = '../index.html#chapters';
  back.textContent = '← Kembali ke daftar bab';

  function element(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }
  function notice(message, retry = true) {
    const title = element('h1', 'Yaya & Rian');
    gate.replaceChildren(title, element('p',message));
    if (retry) {
      const button = element('button', 'Coba lagi');
      button.onclick = () => location.reload();
      gate.append(button);
    }
    gate.append(back);
    gate.hidden = false;
  }
  notice('Sebentar ya, sedang membuka album…', false);

  function login() {
    notice('Masuk dengan akun yang sudah terdaftar untuk album ini.',false);
    const form = document.createElement('form');
    const field = (label, type, autocomplete) => {
      const input = document.createElement('input');
      input.autocomplete = autocomplete;
      input.type = type;
      input.name = type;
      input.required = true;
      const wrap = element('label',label);
      wrap.append(input);
      form.append(wrap);
      return input;
    };
    const email = field('Email', 'email', 'username');
    const password = field('Kata sandi', 'password', 'current-password');
    const button = element('button','Masuk');
    const error = element('p','');
    error.setAttribute('role','alert');
    form.append(button,error);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      error.textContent = 'Memeriksa akun…';
      try {
        const result = await client.auth.signInWithPassword({email:email.value.trim(),password:password.value});
        if (result.error) throw result.error;
        location.reload();
      } catch {
        password.value = '';
        button.disabled = false;
        error.textContent = 'Belum bisa masuk. Periksa email, kata sandi, dan koneksi.';
      }
    });
    back.before(form);
  }

  function exitButton() {
    const button = element('button','Keluar');
    button.type = 'button';
    button.onclick = async () => {
      button.disabled = true;
      try {
        const {error} = await client.auth.signOut({scope:'local'});
        if (error) throw error;
        location.reload();
      } catch {
        button.disabled = false;
        showToast('Belum berhasil keluar. Coba lagi.');
      }
    };
    return button;
  }

  async function ready(start) {
    if (!client) return notice('Koneksi ke album belum tersedia.');
    try {
      const query = client.rpc('yr_album_access');
      if (typeof AbortSignal.timeout === 'function' && query.abortSignal) query.abortSignal(AbortSignal.timeout(12000));
      const {data,error} = await query;
      // Older projects lack this RPC. Never downgrade for network or permission errors.
      if (error?.code === 'PGRST202') {
        if (main.hasAttribute('data-private')) {
          return notice('Bab ini masih terkunci. Buka Galeri atau Kupon dulu ya, ayang.', false);
        }
      } else {
        if (error) throw error;
        if (data === 'login') return login();
        if (data !== 'member') {
          notice('Akun ini belum mendapat akses ke album.',false);
          back.before(exitButton());
          return;
        }
        restricted = true;
        const exit = exitButton();
        exit.className = 'album-exit';
        main.append(exit);
        const {data:{session}} = await client.auth.getSession();
        const memberId = session?.user.id;
        if (!memberId) return login();
        client.auth.onAuthStateChange((event,session) => {
          if (event === 'SIGNED_OUT' || (session && session.user.id !== memberId)) location.reload();
        });
        window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
      }
      gate.hidden = true;
      main.hidden = false;
      await start();
    } catch {
      main.hidden = true;
      notice('Album belum bisa dibuka. Periksa koneksi lalu coba lagi.');
    }
  }

  function path(bucket, src) {
    if (!['photos','videos'].includes(bucket) || typeof src !== 'string') throw new Error('Berkas tidak valid');
    let name = src;
    if (/^https?:/i.test(name)) {
      const url = new URL(name);
      const prefix = '/storage/v1/object/public/'+bucket+'/';
      if (url.origin !== project || !url.pathname.startsWith(prefix)) throw new Error('Lokasi berkas tidak sesuai');
      name = decodeURIComponent(url.pathname.slice(prefix.length));
    } else if (name.startsWith(bucket+'/')) name = name.slice(bucket.length+1);
    if (name.split('/').some(part => !part || part === '.' || part === '..') || /[\\?#:]/.test(name)) {
      throw new Error('Lokasi berkas tidak valid');
    }
    return name;
  }
  function mediaRef(bucket, fileName) {
    const name = path(bucket, fileName);
    return restricted ? name : client.storage.from(bucket).getPublicUrl(name).data.publicUrl;
  }
  async function mediaUrl(bucket, src) {
    const name = path(bucket, src);
    if (!restricted) return mediaRef(bucket,name);
    const {data,error} = await client.storage.from(bucket).createSignedUrl(name,3600);
    if (error || !data?.signedUrl) throw new Error('Berkas belum bisa dibuka');
    return data.signedUrl;
  }
  async function setArchive(table,id,time) {
    if (!restricted) return false;
    if (!['gallery_photos','theater_videos'].includes(table)) throw new Error('Album tidak tersedia');
    const {data,error} = await client.from(table).update({archived_at:time}).eq('id',id).select('id,archived_at').single();
    if (error || data?.id !== id || Boolean(data.archived_at) !== Boolean(time)) throw new Error('Perubahan belum tersimpan');
    return true;
  }
  async function story(slug) {
    if (!restricted) throw new Error('Bab terkunci');
    const {data,error} = await client.from('yr_stories').select('content').eq('slug',slug).single();
    if (error || !data?.content) throw new Error('Cerita belum tersedia');
    return data.content;
  }
  return {
    client, ready, path, mediaRef, mediaUrl, story,
    isPrivate: () => restricted,
    archive: (table,id) => setArchive(table,id,new Date().toISOString()),
    restore: (table,id) => setArchive(table,id,null)
  };
})();
