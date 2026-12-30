(() => {
  'use strict';

  const cover = document.getElementById('playPrompt');
  const coverKey = 'yayaRian.coverSeen';

  function rememberEntry() {
    try {
      sessionStorage.setItem(coverKey, 'yes');
    } catch {
      // The return link also skips the cover when storage is unavailable.
    }
  }

  function enter(withMusic) {
    rememberEntry();
    cover.close();
    document.documentElement.classList.remove('showing-cover');
    document.getElementById('hero-title').focus({ preventScroll: true });
    if (withMusic) window.AlbumMusic.start();
    else window.AlbumMusic?.silence();
  }

  function showCover() {
    if (['#chapters', '#together', '#top'].includes(location.hash)) {
      rememberEntry();
      return;
    }
    try {
      if (sessionStorage.getItem(coverKey) === 'yes') return;
    } catch {
      // The album can still be opened without storage permission.
    }
    if (typeof cover.showModal !== 'function') return;
    document.getElementById('musicChoice').hidden = !window.AlbumMusic;
    document.getElementById('enterBtn').addEventListener('click', () => {
      enter(window.AlbumMusic && document.getElementById('withMusic').checked);
    });
    cover.addEventListener('cancel', event => {
      event.preventDefault();
      enter(false);
    });
    cover.showModal();
    document.documentElement.classList.add('showing-cover');
  }

  // Compare calendar dates in the original UTC+08 time zone, even when travelling.
  function timeTogether(timestamp) {
    const offset = 8 * 60 * 60 * 1000;
    const start = Date.UTC(2025, 2, 23);
    const local = Math.max(start, timestamp + offset);
    const today = new Date(local);
    const seconds = Math.floor((local - start) / 1000);
    const days = Math.floor(seconds / 86400);

    const elapsedMonths = (today.getUTCFullYear() - 2025) * 12
      + today.getUTCMonth() - 2 - Number(today.getUTCDate() < 23);
    const years = Math.floor(elapsedMonths / 12);
    const months = elapsedMonths % 12;
    const parts = [];
    if (years) parts.push(years + ' tahun');
    if (months) parts.push(months + ' bulan');
    if (!parts.length) parts.push(days + ' hari');

    const anniversary = Date.UTC(2025 + years, 2, 23);
    const nextYear = 2025 + years + 1;
    const nextAnniversary = Date.UTC(nextYear, 2, 23);
    return {
      days,
      hours: Math.floor(seconds / 3600) % 24,
      mins: Math.floor(seconds / 60) % 60,
      secs: seconds % 60,
      label: parts.join(' ') + ' bersama',
      nextYear,
      progress: (local - anniversary) / (nextAnniversary - anniversary)
    };
  }

  function setText(id, value) {
    const node = document.getElementById(id);
    if (node.textContent !== value) node.textContent = value;
  }

  function tick() {
    const clock = timeTogether(Date.now());
    setText('cd-days', String(clock.days));
    for (const unit of ['hours', 'mins', 'secs']) {
      setText('cd-' + unit, String(clock[unit]).padStart(2, '0'));
    }
    setText('cd-progress-label', clock.label);
    setText('cd-next', 'Menuju 23 Maret ' + clock.nextYear);
    document.getElementById('cd-bar').style.width = (clock.progress * 100) + '%';
  }

  const messageButton = document.getElementById('unlockBtn');
  const message = document.getElementById('messageBox');
  messageButton.addEventListener('click', () => {
    message.hidden = !message.hidden;
    messageButton.setAttribute('aria-expanded', String(!message.hidden));
    document.getElementById('messageLabel').textContent = message.hidden ? 'Baca pesan Rian' : 'Tutup pesan';
    if (!message.hidden) message.scrollIntoView({ block: 'nearest' });
  });

  showCover();
  tick();
  setInterval(tick, 1000);
})();
