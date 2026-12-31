// A 30-second, silent postcard. Its clock drives both the painting and the captions.
window.AlbumFilm = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const canvas = byId('lake');
  const g = canvas.getContext('2d');
  const words = byId('film-words');
  const opening = Array.from(words.children);
  const toggle = byId('film-toggle');
  const scrub = byId('film-scrub');
  const length = Number(scrub.max);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const verses = [
    '',
    'Ayang, coba lihat bulan malam ini.',
    'Kalau bisa, Rian mau pinjam sebentar.',
    'Biar bisa kutaruh di saku bajumu.',
    'Jadi kalau kamu pulang kemalaman…',
    'ada yang menerangi jalanmu.',
    'Nanti, pas sampai rumah,',
    'kabari aku ya, Yaya. ♡'
  ];
  const sceneLength = length / verses.length;
  let playing = false, position = 0, started = 0, scene = -1, frame = 0, timer = 0;
  let width = 0, ratio = 1;
  const H = 560, shore = 368;
  // Seeded points keep the same stars, trees and ripples when seeking or resizing.
  let seed = 23032025;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const points = Array.from({length: 170}, () => [rand(), rand(), rand()]);
  const tau = Math.PI * 2;
  const smooth = fraction => {
    const u = Math.max(0, Math.min(1, fraction));
    return u * u * (3 - 2 * u);
  };

  function circle(x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fill();
  }
  function glow(x, y, r, color) {
    const halo = g.createRadialGradient(x, y, 0, x, y, r);
    halo.addColorStop(0, color);
    halo.addColorStop(1, 'transparent');
    circle(x, y, r, halo);
  }
  function wash(y, end, colors) {
    const grad = g.createLinearGradient(0, y, 0, end);
    colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
    g.fillStyle = grad;
    g.fillRect(0, y, width, end - y);
  }
  function ridge(path, color) {
    g.beginPath();
    g.moveTo(0, shore);
    for (const [x,y] of path) g.lineTo(x * width, y);
    g.lineTo(width, shore);
    g.fillStyle = color;
    g.fill();
  }
  function pine(x, y, size, color) {
    g.beginPath();
    for (let layer = 0; layer < 5; layer++) {
      const half = size * (.07 + layer * .032);
      const top = y - size * (1 - layer * .155);
      g.moveTo(x, top);
      g.lineTo(x + half, top + size * .38);
      g.lineTo(x, top + size * .32);
      g.lineTo(x - half, top + size * .38);
    }
    g.fillStyle = color;
    g.fill();
    g.fillRect(x - size * .017, y - size / 2, size * .034, size * .56);
  }
  function mountains() {
    ridge([[0,271],[.06,292],[.18,263],[.28,312],[.39,260],[.42,266],[.48,240],[.54,273],[.60,279],[.7,321],[.84,284],[.91,292],[1,207]], '#865571');
    ridge([[0,291],[.06,277],[.14,324],[.28,337],[.35,324],[.48,288],[.57,308],[.65,331],[.79,342],[.85,307],[1,269]], '#583f60');
    ridge([[0,257],[.2,337],[.43,353],[.6,336],[.68,349],[.76,351],[.87,329],[1,275]], '#382943');
    for (const [x,y,z] of points) {
      const level = x < .2 ? 257 + x*400 : x > .87 ? 329 - (x-.87)*415 : 343 + 8 * Math.sin(16*x);
      if (x < .19 || x > .87) pine(x*width,level+5,8+z*30,'#382943');
      if (x > .28 && x < .7 && z > .68) circle(x*width,353+y*11,1.2,'#efb082');
    }
  }
  function shoreTrees(side) {
    g.save();
    if (side === 1) { g.translate(width, 0); g.scale(-1, 1); }
    const bank = width*(side === 1 ? .18 : .43);
    const base = side === 1 ? 462 : 421;
    g.beginPath();
    g.moveTo(0,312);
    g.lineTo(bank*.37,base-36);
    g.lineTo(bank*.8,base-12);
    g.lineTo(bank,base);
    g.lineTo(0,base);
    g.fillStyle = '#1b172c';
    g.fill();
    for (let i = 0; i < 28; i++) {
      const [x,y,z] = points[i + side*32];
      pine(bank*x*.88, base - 10 - (1-x)*25, 14 + (1-x)*(66 + y*94) + z * 17, '#1b172c');
    }
    g.restore();
  }
  function water(t, xMoon) {
    wash(shore,H,['#c78084','#734c69','#3e304d','#1a192d']);
    for (const [x,y,z] of points) {
      const wave = Math.sin(6*x + 12*y + t*1.5);
      const line = (3+z*48) * (.65+y*.65);
      g.fillStyle = z > .46 ? '#eeaf9b30' : '#25193445';
      g.fillRect(x*width + wave*6, shore + y*190, line, .5 + y*1.1);
      const reflection = xMoon + (x-.5)*(48+y*124) + wave*6;
      g.fillStyle = 'rgba(255,224,157,' + (.18+(wave+1)*.21)*(1-y*.72) + ')';
      g.fillRect(reflection-line*.35, shore+2+y*y*180, line*.65, .65+z*1.6);
    }
    shoreTrees(0);
    shoreTrees(1);
  }
  function lantern(x, y, scale, swing) {
    g.save();
    g.translate(x, y);
    g.rotate(swing);
    g.scale(scale, scale);
    glow(0,0,42,'#ff9a4999');
    g.fillStyle = '#e5895d';
    g.beginPath();
    g.moveTo(-9,10);
    g.lineTo(-13,-12);
    g.quadraticCurveTo(0,-20,13,-12);
    g.lineTo(9,10);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffcf7e';
    g.fillRect(-8,-10,16,20);
    circle(0,5,6,'#fff6c8');
    g.fillStyle = '#944b3d';
    g.fillRect(-8,10,16,2);
    g.restore();
  }

  function draw(time) {
    if (!g || !width) return;
    // Each shot has a still frame when motion reduction is requested.
    const t = reduce.matches ? Math.floor(time/sceneLength)*sceneLength : time;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    wash(0,shore,['#12132d','#312340','#663655','#c77a83','#f6ba84']);
    const moonX = width * (.797 - .038 * Math.sin(t*.1));
    const moonY = 163 - 62*smooth(t/24);
    for (const [x,y,z] of points) {
      const blink = .57+.35*Math.sin(2*t+80*z);
      circle(x*width,y*306,.35+z*1.2,'rgba(255,237,207,'+blink+')');
      if (z>.94) {
        g.fillStyle = '#fff0caaa';
        g.fillRect(x*width-.6,y*306-5,1.2,10);
        g.fillRect(x*width-3,y*306-.5,6,1);
      }
    }
    glow(moonX,moonY,157,'#ffc57e70');
    circle(moonX,moonY,52,'#ffdc9c22');
    circle(moonX,moonY,44,'#ffe4ae');
    circle(moonX-4,moonY-6,37,'#fff0c7');
    for (let i=0;i<10;i++) {
      const [x,y,z]=points[i];
      circle(moonX+(x-.5)*50,moonY+(y-.5)*55,1+z*5,'#f4cea449');
    }
    mountains();
    water(t,moonX);
    g.fillStyle='rgba(12,14,39,'+(.52*smooth((t-4)/19))+')';
    g.fillRect(0,0,width,H);
    // Lanterns leave different shores and drift closer as the message unfolds.
    for (let i = 0; i < 12; i++) {
      const [x,y,z]=points[i+26];
      const height = (260*x+t*(7+z*5)+45)%440;
      lantern((.48+y*.52)*width + Math.sin(t*.5+x*7)*9, 393-height, .16 + z*.22, x*.32-.16);
    }
    const near = smooth((t-3)/23);
    const gap = width * (.195 - .15 * near);
    for (const sign of [-1,1]) {
      const x = width * (.63 + near*.132) + sign*gap + Math.sin(t*.74 + sign)*6;
      const y = 387 - near*190 + sign*Math.cos(t*.52)*8;
      lantern(x,y,1.12,.13*Math.sin(t+sign));
    }
    const arc = smooth((t-23)/5);
    for (let i = 0; i < 80*arc; i++) {
      const a = tau*i/80;
      const x = moonX+60*Math.sin(a)**3;
      const y = moonY-3.75*(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a));
      circle(x,y,1.35+Math.sin(a*8+t)*.55,'#fff2cb');
    }
    // A closer evergreen silhouette frames the shoreline.
    for (let i=0;i<8;i++) {
      const [x,y,z]=points[65+i];
      pine(x*width*.22,H+22,75+y*126,'#110f1d');
      pine(width-z*width*.12,H+21,81+y*105,'#100e1c');
    }
    for (let i=0;i<24;i++) {
      const [x,y,z]=points[i+94];
      const px=x*width+Math.sin(t*.56+z*12)*13;
      const py=410+y*150+Math.cos(t*.7+x*12)*9;
      glow(px,py,10,'#ffd76c66');
      circle(px,py,1.1+z,'#ffe7ae');
    }
  }

  function resize() {
    if (!canvas.clientHeight || !g) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * scale);
    canvas.height = Math.round(canvas.clientHeight * scale);
    ratio = canvas.height / H;
    width = canvas.width / ratio;
    draw(position);
  }
  function display(force = false) {
    const index = Math.min(verses.length-1, Math.floor(position/sceneLength));
    const changed = index !== scene;
    if (changed) {
      scene = index;
      if (scene === 0) words.replaceChildren(...opening);
      else {
        const line = document.createElement('p');
        line.className = 'line';
        line.textContent = verses[scene];
        words.replaceChildren(line);
      }
    }
    const inShot = position - index*sceneLength;
    words.style.opacity = reduce.matches || !playing ? 1 : Math.min(
      scene === 0 ? 1 : smooth(inShot/.42),
      scene === verses.length-1 ? 1 : smooth((sceneLength-inShot)/.38)
    );
    scrub.value = position;
    const elapsed = '0:' + String(Math.floor(position)).padStart(2,'0');
    byId('elapsed').textContent = elapsed;
    scrub.setAttribute('aria-valuetext', elapsed+' dari 0:30');
    if (force || changed || !reduce.matches) draw(position);
  }
  function controls() {
    byId('film-action').textContent = playing ? 'Jeda' : position >= length ? 'Ulangi' : position ? 'Lanjut' : 'Putar film';
    byId('film-symbol').setAttribute('d', playing ? 'M4 2h4v16H4zM12 2h4v16h-4z' : 'M5 2L18 10 5 18Z');
  }
  function pause() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    playing = false;
    words.style.opacity = 1;
    controls();
  }
  function tick() {
    if (!playing) return;
    position = Math.min(length, (performance.now()-started)/1000);
    display();
    if (position >= length) return pause();
    timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, reduce.matches ? 200 : 25);
  }
  function play(fromStart = false) {
    pause();
    if (fromStart || position >= length) position = 0;
    playing = true;
    started = performance.now()-position*1000;
    controls();
    tick();
  }
  function init() {
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
    else window.addEventListener('resize',resize);
    toggle.onclick = () => playing ? pause() : play();
    byId('film-reset').onclick = () => play(true);
    scrub.oninput = () => {
      position = Number(scrub.value);
      started = performance.now()-position*1000;
      if (position >= length) pause();
      display(true);
      controls();
    };
    reduce.addEventListener('change', () => display(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    window.addEventListener('pagehide', pause);
    resize();
    display(true);
  }
  return {init, pause, resize};
})();
