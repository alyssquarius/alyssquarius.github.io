(() => {
  'use strict';

  // Existing claims use each coupon's position as coupon_idx.
  const coupons = [
    {icon:'🍽️', title:'Makan Gratis', desc:'Pilih restoran apa pun, aku yang bayar. Tanpa syarat.'},
    {icon:'🎬', title:'Nonton Bareng', desc:'Film apa pun pilihanmu. Aku temenin sampai credits habis.'},
    {icon:'🤗', title:'Pelukan Gratis', desc:'Kapan pun kamu mau. Stok tidak pernah habis.'},
    {icon:'🌙', title:'Temenin Begadang', desc:'Kalau kamu nggak bisa tidur, aku temenin sampai pagi.'},
    {icon:'🛒', title:'Belanja Bareng', desc:'Kamu pilih, aku yang sabar nemenin. Janji nggak ngeluh.'},
    {icon:'💆', title:'Hari Bebas Drama', desc:'Satu hari penuh tanpa berantem, apa pun yang terjadi.'}
  ];
  const cooldown = 30 * 24 * 60 * 60 * 1000;
  const dateFormat = new Intl.DateTimeFormat('id-ID', {day:'numeric', month:'long', year:'numeric'});
  const timeFormat = new Intl.DateTimeFormat('id-ID', {hour:'2-digit', minute:'2-digit'});
  const grid = document.getElementById('coupon-grid');
  const summary = document.getElementById('coupon-summary');
  const retry = document.getElementById('coupon-retry');
  const template = document.getElementById('coupon-template');
  const ticket = document.getElementById('ticketModal');
  const confirm = ticket.querySelector('.btn-claim');
  const pick = document.getElementById('pick-coupon');
  const pickWrap = document.getElementById('pick-wrap');
  const cinema = document.getElementById('cinema-name');
  const defaultHeading = cinema.textContent;
  let lastPick = null;
  let surprise = false;
  let selected = null;
  let busy = false;
  let loaded = false;
  let expiryTimer;
  let claims = new Map();
  const queuedChanges = [];

  const cards = coupons.map((coupon, index) => {
    const card = template.content.firstElementChild.cloneNode(true);
    const button = card.querySelector('button');
    const heading = card.querySelector('.coupon-name');
    heading.id = 'coupon-' + index;
    heading.textContent = coupon.title;
    card.setAttribute('aria-labelledby', heading.id);
    card.querySelector('.coupon-icon').textContent = coupon.icon;
    card.querySelector('.coupon-desc').textContent = coupon.desc;
    button.setAttribute('aria-label', 'Gunakan Kupon ' + coupon.title);
    button.addEventListener('click', () => openTicket(index));
    grid.append(card);
    return {card, button, used:card.querySelector('.coupon-used'), time:card.querySelector('time')};
  });
  grid.hidden = true;

  function nextUse(index) {
    let until = 0;
    for (const row of claims.values()) {
      const claimedAt = Date.parse(row.claimed_at);
      if (row.coupon_idx === index && Number.isFinite(claimedAt)) {
        until = Math.max(until, claimedAt + cooldown);
      }
    }
    return until;
  }

  function render() {
    clearTimeout(expiryTimer);
    const now = Date.now();
    let available = 0;
    let earliest = Infinity;
    cards.forEach(({card, button, used, time}, index) => {
      const until = nextUse(index);
      const locked = until > now;
      card.classList.toggle('used', locked);
      button.hidden = locked;
      button.disabled = busy || !loaded;
      used.hidden = !locked;
      if (!locked) {
        available++;
        return;
      }
      earliest = Math.min(earliest, until);
      time.dateTime = new Date(until).toISOString();
      time.textContent = dateFormat.format(until) + ' pukul ' + timeFormat.format(until);
    });
    if (earliest < Infinity) {
      // A 30-day delay exceeds the maximum browser timeout.
      expiryTimer = setTimeout(render, Math.min(earliest - now + 100, 2147483647));
    }
    if (busy || !loaded) return;
    pickWrap.hidden = available === 0;
    pick.disabled = available === 0;
    summary.textContent = available + ' dari ' + coupons.length + ' kupon bisa dipakai sekarang';
    if (ticket.open && nextUse(selected) > now) {
      ticket.close();
      showToast('Kupon ini sudah dipakai, ayang.');
    }
  }

  // Drawing a ticket is a preview only. The existing confirmation still handles all claims.
  pick.addEventListener('click', () => {
    if (busy || !loaded || ticket.open) return;
    const available = coupons.map((_,i) => i).filter(i => nextUse(i) <= Date.now());
    if (!available.length) return render();
    const pool = available.length > 1 ? available.filter(i => i !== lastPick) : available;
    lastPick = pool[Math.floor(Math.random() * pool.length)];
    openTicket(lastPick, true);
  });

  function openTicket(index, fromPick = false) {
    if (busy || !loaded || ticket.open || nextUse(index) > Date.now()) return;
    selected = index;
    surprise = fromPick;
    cinema.textContent = fromPick ? '♡ Pilihan Rian untuk Yaya ♡' : defaultHeading;
    ticket.classList.toggle('surprise', fromPick);
    const coupon = coupons[index];
    const now = Date.now();
    document.getElementById('tkt-icon').textContent = coupon.icon;
    document.getElementById('tkt-title').textContent = coupon.title;
    document.getElementById('tkt-subtitle').textContent = coupon.desc;
    document.getElementById('tkt-issued').textContent = dateFormat.format(now);
    document.getElementById('tkt-expiry').textContent = dateFormat.format(now + cooldown);

    const barcode = document.getElementById('tkt-barcode');
    barcode.replaceChildren();
    let digits = '';
    for (let i = 0; i < 48; i++) {
      const bar = document.createElement('div');
      bar.style.width = Math.random() > .5 ? '2px' : '1px';
      bar.style.background = 'var(--gold-light)';
      bar.style.opacity = .25 + Math.random() * .75;
      barcode.append(bar);
      if (i % 4 === 0) digits += Math.floor(Math.random() * 10);
    }
    document.getElementById('tkt-barcode-num').textContent = digits;
    document.documentElement.classList.add('ticket-open');
    ticket.showModal();
    const details = ticket.querySelector('.ticket-scroll');
    details.scrollTop = 0;
    details.focus({preventScroll:true});
  }

  function focusCard(index) {
    const {card, button} = cards[index];
    (button.hidden || button.disabled ? card : button).focus({preventScroll:true});
  }

  ticket.querySelector('.btn-cancel').addEventListener('click', () => ticket.close());
  ticket.addEventListener('click', event => {
    if (event.target === ticket) ticket.close();
  });
  ticket.addEventListener('close', () => {
    document.documentElement.classList.remove('ticket-open');
    if (surprise && !pick.disabled && !pickWrap.hidden) pick.focus({preventScroll:true});
    else if (selected !== null && !grid.hidden) focusCard(selected);
    surprise = false;
    selected = null;
  });

  function showError(message) {
    loaded = false;
    pickWrap.hidden = true;
    if (ticket.open) ticket.close();
    grid.hidden = true;
    grid.setAttribute('aria-busy', 'false');
    summary.textContent = message;
    retry.hidden = false;
  }

  if (typeof Album === 'undefined') {
    showError('Kupon belum bisa dimuat. Periksa koneksimu, ya.');
    retry.addEventListener('click', () => location.reload());
    return;
  }

  const sb = Album.client;
  const columns = 'id,coupon_idx,claimed_at';

  async function request(query) {
    const controller = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Waktu tunggu habis'));
      }, 15000);
    });
    try {
      if (typeof query.abortSignal === 'function') query = query.abortSignal(controller.signal);
      const {data, error} = await Promise.race([query, deadline]);
      if (error || !data) throw error || new Error('Respons kosong');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  function applyChange(change) {
    if (change.eventType === 'DELETE') claims.delete(change.old.id);
    else claims.set(change.new.id, change.new);
  }

  async function refreshClaims() {
    const rows = await request(sb.from('coupon_claims').select(columns).order('claimed_at', {ascending:false}));
    claims = new Map(rows.map(row => [row.id, row]));
    queuedChanges.splice(0).forEach(applyChange);
  }

  async function sync(index = null) {
    if (busy) return;
    busy = true;
    pick.disabled = true;
    const wasRetry = !retry.hidden;
    retry.hidden = true;
    grid.setAttribute('aria-busy', 'true');
    summary.textContent = index === null ? 'Memuat kupon…' : 'Memeriksa kupon…';
    cards.forEach(({button}) => { button.disabled = true; });
    try {
      await refreshClaims();
      if (index !== null) {
        if (nextUse(index) > Date.now()) {
          showToast('Kupon ini sudah dipakai, ayang.');
        } else {
          summary.textContent = 'Menyimpan klaim…';
          try {
            const row = await request(sb.from('coupon_claims').insert({coupon_idx:index}).select(columns).single());
            if (!row.id || row.coupon_idx !== index || !Number.isFinite(Date.parse(row.claimed_at))) {
              throw new Error('Klaim belum terkonfirmasi');
            }
            claims.set(row.id, row);
            showToast('Kupon diklaim! Tagih sekarang ya 😉');
          } catch {
            // A lost response does not mean the insert failed. Never retry a write automatically.
            await refreshClaims();
            showToast(nextUse(index) > Date.now() ? 'Kupon ini sudah tercatat.' : 'Kupon belum diklaim. Coba lagi, ya.');
          }
        }
      }
      loaded = true;
      grid.hidden = false;
    } catch {
      showError(index === null ? 'Kupon belum bisa dimuat. Periksa koneksimu, ya.' :
        'Status klaim belum bisa diperiksa. Muat ulang daftar kupon dulu, ya.');
    } finally {
      queuedChanges.splice(0).forEach(applyChange);
      busy = false;
      grid.setAttribute('aria-busy', 'false');
      if (loaded) {
        render();
        if (wasRetry) summary.focus();
        else if (index !== null && document.activeElement === document.body) focusCard(index);
      } else {
        retry.focus();
      }
    }
  }

  confirm.addEventListener('click', () => {
    if (!ticket.open || selected === null || busy) return;
    const index = selected;
    ticket.close();
    sync(index);
  });

  Album.ready(() => {
    retry.onclick = () => sync();
    sync();
    if (typeof sb.channel !== 'function') return;
    sb.channel('coupons-realtime')
      .on('postgres_changes', {event:'*', schema:'public', table:'coupon_claims'}, change => {
        if (busy) queuedChanges.push(change);
        else {
          applyChange(change);
          render();
        }
      })
      .subscribe();
  });
})();
