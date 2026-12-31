Album.ready(async () => {
  const byId = id => document.getElementById(id);
  const status = byId('story-status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // Only these new notes ship with the public site. Personal notes stay behind Album.story.
  let items = [
    {title:'Ketawamu', text:'Aku suka saat ayang udah ketawa duluan sebelum selesai cerita. Aku ikut ketawa, padahal belum tahu lucunya di mana, hihi.'},
    {title:'Cerita kecilmu', text:'Aku suka dengar hal paling sepele yang terjadi hari ini. Tahu ayang tadi makan apa aja rasanya kayak kebagian sedikit dari harimu.'},
    {title:'Caramu mendengarkan', text:'Kadang ceritaku muter-muter. Ayang masih mau dengerin sampai aku sendiri akhirnya ngerti apa yang mau aku bilang.'},
    {title:'Panggilan itu', text:'Lucu ya, dipanggil “ayang” sama Yaya masih bisa bikin Rian senyum sendiri. Padahal yang dibaca cuma satu kata.'},
    {title:'Perhatianmu', text:'Kalau ayang bilang “hati-hati”, rasanya ada yang nemenin sampai tujuan. Aku suka banget rasanya diingat sama kamu.'},
    {title:'Rasa ingin tahumu', text:'Aku suka kalau ayang nanya “terus gimana?” Tiga detik lalu aku udah mau selesai cerita. Sekarang aku pengin cerita dari awal lagi.'},
    {title:'Diam yang nyaman', text:'Sama ayang, kehabisan topik pun nggak apa-apa. Kadang aku cuma pengin duduk dekat kamu dan berbagi sisa sore.'},
    {title:'Selera humormu', text:'Kalau nemu sesuatu yang receh, aku langsung mikir, “Yaya pasti ketawa nih.” Punya teman buat ketawa bareng seseru itu, ya.'},
    {title:'Keberanianmu', text:'Aku sayang caramu tetap mau mencoba, pelan-pelan, walau belum yakin. Kalau perlu istirahat, sini, aku temenin.'},
    {title:'Aku yang di dekatmu', text:'Di dekat ayang, aku bisa jadi Rian yang manja, yang kadang garing, yang bikin satu website cuma buat bilang aku sayang Yaya.'}
  ];
  let closing = 'Aku bilang sepuluh karena kalau ditulis semua, kapan ayang sempat buka kuponnya? Hihi. Sini, pilih satu. Aku mau nemenin kamu hari ini.';
  let fallback = false;
  if (Album.isPrivate()) {
    try {
      const story = await Album.story('reasons');
      if (!Array.isArray(story.items) || !story.items.length ||
          !story.items.every(item => typeof item?.text === 'string' && item.text.trim())) {
        throw new Error('Belum ada alasan.');
      }
      items = story.items;
      if (typeof story.closing === 'string' && story.closing.trim()) closing = story.closing;
    } catch {
      fallback = true;
    }
  }
  status.textContent = fallback ? 'Catatan pribadi belum bisa dimuat. Ini versi umum. Muat ulang untuk mencoba lagi.' : '';
  status.hidden = !fallback;
  byId('total').textContent = items.length;

  const section = byId('reasons');
  const card = byId('slider-viewport');
  const prev = byId('btn-prev');
  const next = byId('btn-next');
  const picker = byId('dots');
  let current = 0;
  const numbers = items.map((_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(index + 1).padStart(2, '0');
    button.setAttribute('aria-label', 'Alasan ' + (index + 1));
    button.onclick = () => show(index);
    picker.append(button);
    return button;
  });

  function show(index) {
    if (index < 0 || index > items.length) return;
    const direction = Math.sign(index - current);
    current = index;
    const end = current === items.length;
    const item = items[current];
    byId('prog-count').textContent = end ? 'Untuk Yaya' : 'Alasan ' + (index + 1) + ' dari ' + items.length;
    byId('reason-title').textContent = end ? 'Masih banyak lagi, ayang…' : item.title || item.icon || 'Karena kamu';
    byId('reason-text').textContent = end ? closing : item.text;
    for (const [i, button] of numbers.entries()) {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    if (current === 0 && document.activeElement === prev) next.focus({preventScroll:true});
    prev.disabled = current === 0;
    next.textContent = end ? 'Baca lagi' : current === items.length - 1 ? 'Pesan Rian' : 'Berikutnya';
    if (direction && !reduce.matches) {
      byId('reason-copy').animate([
        {opacity:0, transform:'translateX(' + (direction * 15) + 'px)'},
        {opacity:1, transform:'none'}
      ], {duration:340, easing:'ease-out'});
    }
    if (direction && card.getBoundingClientRect().top < 0) {
      card.scrollIntoView({block:'start', behavior:reduce.matches ? 'auto' : 'smooth'});
    }
  }

  prev.onclick = () => show(current - 1);
  next.onclick = () => show(current === items.length ? 0 : current + 1);
  section.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(current + (event.key === 'ArrowLeft' ? -1 : 1));
    if (picker.contains(event.target)) (numbers[current] || next).focus({preventScroll:true});
  });

  let touch;
  card.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  card.addEventListener('touchcancel', () => { touch = null; });
  card.addEventListener('touchend', event => {
    if (!touch || event.touches.length) return;
    const dx = event.changedTouches[0].clientX - touch.clientX;
    const dy = event.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) show(current + (dx < 0 ? 1 : -1));
  }, {passive:true});

  section.hidden = false;
  show(0);
});
