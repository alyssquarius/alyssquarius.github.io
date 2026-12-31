Album.ready(async () => {
  const byId = id => document.getElementById(id);
  const status = byId('story-status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let letter = {
    text: [
      'Yaya sayang,',
      'Waktu nulis ini, Rian penasaran. Ayang buka suratnya paling akhir, atau langsung lompat ke sini karena kepo? Hihi. Kalau aku jadi ayang, aku juga pasti buka yang ini dulu.',
      'Dari semua yang ada di album ini, ada satu hal yang pengin aku simpan tapi susah difoto. Rasanya waktu ada sesuatu yang seru, terus orang pertama yang pengin aku kasih tahu itu kamu.',
      'Sejak 23 Maret 2025, aku jadi suka sama kata “kita”. Sesederhana “kita makan apa, ya?” aja udah bikin aku senang. Ada kamu di rencanaku, bahkan di rencana sekecil itu.',
      'Nanti kalau ayang baca surat ini lagi, ceritain satu hal dari harimu, ya. Mau yang lucu, yang nyebelin, atau yang menurutmu nggak penting sekalipun. Rian mau dengar.',
      'Aku sayang kamu, Yaya. Sini, peluk dulu.'
    ].join('\n\n'),
    signature:'Rian, yang masih kepo sama harimu ♡'
  };
  let fallback = false;
  if (Album.isPrivate()) {
    try {
      const story = await Album.story('letter');
      if (typeof story.text !== 'string' || !story.text.trim()) throw new Error('Surat kosong.');
      letter = {text:story.text, signature:typeof story.signature === 'string' ? story.signature : ''};
    } catch {
      fallback = true;
    }
  }
  status.textContent = fallback ? 'Surat pribadi belum bisa dimuat. Ini versi umum. Muat ulang untuk mencoba lagi.' : '';
  status.hidden = !fallback;

  const envelope = byId('envelope');
  const content = byId('letter');
  const output = byId('letter-text');
  const paper = byId('paper');
  const signature = byId('letter-sig');
  const all = byId('showAll');
  const replay = byId('replay');
  const options = byId('writing-speed');
  const chars = Array.from(letter.text);
  let speed = 28, position = 0, timer;

  // Screen readers receive the complete letter, never a stream of partial words.
  byId('full-text').textContent = letter.text;
  signature.textContent = letter.signature;
  function finish() {
    clearTimeout(timer);
    output.textContent = letter.text;
    signature.classList.remove('pending');
    if (document.activeElement === all) paper.focus({preventScroll:true});
    all.disabled = true;
  }
  function type() {
    if (position >= chars.length || reduce.matches) return finish();
    output.textContent += chars[position++];
    timer = setTimeout(type, speed);
  }
  function begin() {
    clearTimeout(timer);
    position = 0;
    output.textContent = '';
    signature.classList.add('pending');
    all.disabled = false;
    type();
  }
  function preferences() {
    options.hidden = reduce.matches;
    replay.hidden = reduce.matches;
    all.hidden = reduce.matches;
    if (reduce.matches && !content.hidden) finish();
  }
  preferences();
  reduce.addEventListener('change', preferences);
  for (const choice of options.querySelectorAll('button')) {
    choice.onclick = () => {
      speed = Number(choice.dataset.speed);
      for (const option of options.querySelectorAll('button')) {
        option.setAttribute('aria-pressed', String(choice === option));
      }
    };
  }
  envelope.hidden = false;
  envelope.onclick = () => {
    if (envelope.classList.contains('opening')) return;
    envelope.classList.add('opening');
    setTimeout(() => {
      envelope.hidden = true;
      envelope.classList.remove('opening');
      envelope.setAttribute('aria-expanded', 'true');
      content.hidden = false;
      begin();
      if (reduce.matches) paper.focus({preventScroll:true});
      else all.focus({preventScroll:true});
      if (content.getBoundingClientRect().top > innerHeight / 2) content.scrollIntoView({block:'start'});
    }, reduce.matches ? 0 : 600);
  };
  all.onclick = finish;
  replay.onclick = () => {
    begin();
    all.focus({preventScroll:true});
    content.scrollIntoView({block:'start'});
  };
  byId('close-letter').onclick = () => {
    clearTimeout(timer);
    content.hidden = true;
    envelope.hidden = false;
    envelope.setAttribute('aria-expanded', 'false');
    envelope.focus();
  };
});
