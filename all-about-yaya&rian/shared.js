(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const toast = byId('toast');
  toast.setAttribute('role', 'status');
  let toastTimer;
  window.showToast = message => {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 4500);
  };

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const canvas = byId('starCanvas');
  const ctx = canvas.getContext('2d');
  const petals = byId('petals');
  const cursor = byId('cursor'), ring = byId('cursorRing');
  [canvas, petals, cursor, ring].forEach(el => el.setAttribute('aria-hidden', 'true'));
  // A still sky under the text, with light and petals around the title.
  function drawStars() {
    if (!ctx) return;
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    const count = Math.min(325, Math.ceil(innerWidth * innerHeight / 3000));
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.arc(Math.random()*innerWidth, Math.random()*innerHeight, .2 + Math.random(), 0, 2*Math.PI);
      ctx.fillStyle = 'rgba(232,213,163,' + (.08 + Math.random()*.5) + ')';
      ctx.fill();
    }
  }
  drawStars();
  window.addEventListener('resize', drawStars);
  const intro = byId('playPrompt');
  const hero = document.querySelector('.hero');
  function openingEffects() {
    petals.replaceChildren();
    if (motion.matches || !hero) return;
    // Keep the center clear for the names and controls.
    for (let i = 0; i < 20; i++) {
      const leaf = i % 2 === 0;
      const item = document.createElement('i');
      item.className = leaf ? 'rose-petal' : 'twinkle';
      const left = 3 + Math.random() * 22;
      const phase = Math.random();
      const size = leaf ? 5 + phase * 7 : 4 + phase * 9;
      Object.assign(item.style, {
        left: (i%4 < 2 ? left : 100-left) + '%',
        top: leaf ? '-1rem' : (8 + Math.random()*84) + '%',
        width: size+'px', height: size*(leaf ? 1.38 : 1)+'px',
        animationDuration: (leaf ? 12+phase*8 : 3+phase*5)+'s',
        animationDelay: -Math.random()*18+'s'
      });
      petals.append(item);
    }
  }
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      petals.hidden = !entry.isIntersecting && !intro?.open;
    }).observe(hero);
  }
  openingEffects();
  motion.addEventListener('change', openingEffects);
  document.addEventListener('pointermove', e => {
    if (!fine.matches || motion.matches || e.pointerType !== 'mouse') return;
    document.body.classList.add('using-pointer');
    for (const el of [cursor,ring]) {
      el.style.left = e.clientX+'px';
      el.style.top = e.clientY+'px';
    }
  }, { passive:true });
  const hideCursor = () => document.body.classList.remove('using-pointer');
  document.addEventListener('pointerleave', hideCursor);
  document.addEventListener('keydown', hideCursor);
  document.addEventListener('click', e => {
    if (motion.matches || !e.detail || document.querySelector('dialog[open]')) return;
    const spark = document.createElement('span');
    spark.className = 'sparkle';
    spark.textContent = '✦';
    spark.setAttribute('aria-hidden', 'true');
    Object.assign(spark.style, {left:e.clientX+'px', top:e.clientY+'px', color:'var(--gold-light)'});
    document.body.appendChild(spark);
    setTimeout(() => spark.remove(), 650);
  });
  const reveal = 'IntersectionObserver' in window && !motion.matches
    ? new IntersectionObserver(entries => {
        entries.forEach(({target,isIntersecting}) => {
          if (isIntersecting) {
            target.classList.add('revealed');
            reveal.unobserve(target);
          }
        });
      }) : null;
  if (reveal && hero) document.documentElement.classList.add('motion-ready');
  document.querySelectorAll('.reveal').forEach(el => {
    if (reveal) reveal.observe(el);
    else el.classList.add('revealed');
  });

  // Keep navigation inside the album, even when a chapter is opened by a direct link.
  const chapters = [
    ['capsule','Perasaan'], ['gallery','Galeri Kita'], ['reasons','10 Alasan'],
    ['coupons','Kupon'], ['videos','Bioskop Kita'], ['letter','Surat Rian']
  ];
  const current = chapters.findIndex(([key]) => key === document.body.dataset.page);
  if (current >= 0) {
    const nav = document.createElement('nav');
    nav.className = 'chapter-turn';
    nav.setAttribute('aria-label','Jelajahi album');
    const link = (i, direction) => {
      const a = document.createElement('a');
      const inside = Boolean(chapters[i]);
      a.href = inside ? 'chapter-' + (i+1) + '.html' : '../index.html#top';
      const hint = document.createElement('span');
      hint.textContent = direction;
      const name = document.createElement('strong');
      name.textContent = inside ? chapters[i][1] : 'Beranda';
      a.append(hint,name);
      return a;
    };
    const counter = document.createElement('a');
    counter.href = '../index.html#chapters';
    counter.setAttribute('aria-label','Bab ' + (current+1) + ' dari 6. Buka daftar bab');
    counter.textContent = '0' + (current+1) + ' / 06';
    nav.append(link(current-1,'← Kembali'),counter,link(current+1, current===5?'Ke awal ↗':'Lanjut →'));
    document.querySelector('main').append(nav);
  }

  const button = byId('musicBtn'), eq = byId('eq');
  const pref = 'yr.music';
  const remember = on => { try { sessionStorage.setItem(pref, on ? 'on' : 'off'); } catch {} };
  let active = false, waiting = false, wanted = false;
  let player, ready = false, timeout, context;
  function status(playing, busy=false) {
    active = playing;
    waiting = busy;
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-busy', String(busy));
    button.title = busy ? 'Batalkan pemuatan musik' : playing ? 'Jeda musik' : 'Putar musik';
    button.setAttribute('aria-label', button.title);
    eq.classList.toggle('paused', !playing);
  }
  function silence() {
    wanted = false;
    remember(false);
    clearTimeout(timeout);
    if (ready) player?.pauseVideo();
    if (context) { context.close().catch(()=>{}); context = null; }
    status(false);
  }
  function unavailable() {
    if (!wanted) return;
    silence();
    button.hidden = true;
    showToast('Musik belum tersedia. Kamu tetap bisa lanjut tanpa musik.');
  }
  // Chapters without an embedded player use the original Time Capsule ambience.
  async function ambience() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return unavailable();
    const audio = context = new Audio();
    await audio.resume();
    if (context !== audio || !wanted) return;
    if (audio.state !== 'running') return blocked();
    const volume = audio.createGain();
    volume.gain.value = 0;
    volume.gain.linearRampToValueAtTime(.035, audio.currentTime+1.5);
    volume.connect(audio.destination);
    [261.63,329.63,392,523.25,659.25].forEach((hz,i) => {
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = hz;
      gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(1,audio.currentTime+i*.8+1.5);
      tone.connect(gain).connect(volume);
      tone.start();
    });
    status(true);
    clearTimeout(timeout);
  }
  function blocked() {
    if (!wanted) return;
    silence();
    showToast('Ketuk tombol musik untuk memutar.');
  }
  function playEmbedded() {
    if (!wanted) return;
    clearTimeout(timeout);
    timeout = setTimeout(blocked, 8000);
    player.playVideo();
  }
  const video = byId('yt-player')?.dataset.video;
  function start() {
    if (button.hidden || wanted) return;
    wanted = true;
    remember(true);
    status(false,true);
    timeout = setTimeout(unavailable, 12000);
    if (!video) {
      ambience().catch(unavailable);
      return;
    }
    if (ready) return playEmbedded();
    if (player || byId('yt-api')) return;
    window.onYouTubeIframeAPIReady = () => {
      if (button.hidden) return;
      player = new YT.Player('yt-player', {
        videoId: video, height:'1', width:'1',
        playerVars:{autoplay:0,loop:1,playlist:video,controls:0,playsinline:1,origin:location.origin},
        events:{
          onReady: e => { player=e.target; ready=true; player.setVolume(60); playEmbedded(); },
          onError: unavailable,
          onAutoplayBlocked: blocked,
          onStateChange: ({data}) => {
            if (data === YT.PlayerState.PLAYING) {
              if (!wanted) { player.pauseVideo(); return; }
              clearTimeout(timeout);
              status(true);
            } else if (data === YT.PlayerState.PAUSED && active) {
              status(false);
              wanted = false;
            }
          }
        }
      });
    };
    const script = document.createElement('script');
    script.id = 'yt-api';
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = unavailable;
    document.head.appendChild(script);
  }
  window.AlbumMusic = {start, silence};
  button.addEventListener('click', () => (active || waiting) ? silence() : start());
  status(false);
  window.addEventListener('pagehide', () => {
    const resume = wanted;
    silence();
    remember(resume);
  });
  window.addEventListener('pageshow', () => {
    if (intro?.open) return;
    try { if (sessionStorage.getItem(pref)==='on') start(); } catch {}
  });
})();
