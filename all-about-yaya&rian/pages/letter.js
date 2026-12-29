Album.ready(async () => {
  const letter = await Album.story('letter');
  const byId = id => document.getElementById(id);
  const output = byId('letter-text');
  const signature = byId('letter-sig');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const chars = Array.from(letter.text);
  signature.textContent = letter.signature;
  output.style.whiteSpace = 'pre-wrap';
  let speed = 55, cursor = 0, timer;
  function finish() {
    clearTimeout(timer);
    cursor = chars.length;
    output.textContent = letter.text;
    signature.style.opacity = 1;
  }
  function type() {
    if (cursor >= chars.length || reduce.matches) return finish();
    output.textContent += chars[cursor++];
    timer = setTimeout(type,speed);
  }
  function replay() {
    clearTimeout(timer);
    signature.style.opacity = 0;
    output.textContent = '';
    cursor = 0;
    type();
  }
  const options = document.querySelectorAll('[data-speed]');
  options.forEach(button => {
    button.onclick = () => {
      speed = Number(button.dataset.speed);
      options.forEach(item => {
        item.setAttribute('aria-pressed', String(item === button));
        item.style.color = item === button ? 'var(--gold)' : 'var(--muted)';
        item.style.borderColor = item === button ? 'var(--gold)' : 'rgba(201,169,110,.25)';
      });
      byId('spd-label').textContent = 'Kecepatan '+button.textContent.trim().toLowerCase();
    };
  });
  byId('replay').onclick = replay;
  byId('showAll').onclick = finish;
  reduce.addEventListener('change', () => { if (reduce.matches) finish(); });
  replay();
});
