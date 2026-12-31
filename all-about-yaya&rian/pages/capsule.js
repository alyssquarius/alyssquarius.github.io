Album.ready(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const text = byId('capsule-text');
  const name = byId('capsule-name');
  const note = byId('postcard-note');
  const choices = document.querySelectorAll('input[name="mood"]');
  const moods = {
    kangen: {
      prompt: 'Kalau sekarang kita duduk berdua, aku mau…',
      notes: [
        'Kalau kita ketemu nanti, Rian boleh pinjam semenit buat meluk ayang? Terus kalau semenitnya habis, boleh pinjam lagi, kan? Hihi.',
        'Rian lagi pengin jalan pelan-pelan sama ayang, jari kita saling nyelip, terus pura-pura salah belok biar jalannya lebih lama.',
        'Coba bayangin Rian muncul di depan pintu sekarang. Ayang mau kita ke mana? Kalau Rian sih, mau langsung ke pelukan ayang.'
      ]
    },
    senang: {
      prompt: 'Hari ini aku senyum gara-gara…',
      notes: [
        'Cerita dong, tadi apa yang bikin ayang senyum? Rian mau denger versi panjangnya, lengkap sama bagian yang bikin ayang ketawa duluan.',
        'Kalau senyum ayang hari ini bisa diselipin di dompet, Rian mau satu. Biar tiap mau bayar jajan, Rian ikut senyum, hihi.',
        'Hari ini kita rayain pakai apa, ya? Es krim dua rasa, terus tukeran satu suap? Rian janji suapnya kecil. Dikit aja.'
      ]
    },
    capek: {
      prompt: 'Hal yang paling pengin aku lakukan setelah istirahat…',
      notes: [
        'Sini, sandar dulu di bahu Rian. Ayang boleh merem. Kalau ketiduran dan tangan Rian kesemutan, ya udah, biarin aja, hihi.',
        'Malam ini ayang boleh cerita tiga kata aja. “Aku capek, Yang.” Rian bakal geser sedikit, kasih tempat buat ayang rebahan.',
        'Kalau Rian ada di sebelah ayang sekarang, Rian mau ambilin minum, benerin bantal, terus nemenin ayang diam sebentar.'
      ]
    },
    sedih: {
      prompt: 'Ada yang ingin aku ceritakan pelan-pelan…',
      notes: [
        'Ayang mau dipeluk atau didengerin dulu? Kalau belum tahu juga nggak apa-apa. Kita duduk berdua dulu, ya.',
        'Kalau baru sanggup cerita separuh, sisanya boleh besok. Mulai dari bagian yang paling gampang aja, Rian mau denger.',
        'Nangis di bahu Rian boleh, lho. Baju Rian bisa dicuci. Yang penting ayang tahu, hari ini pun Rian tetap sayang sama ayang.'
      ]
    }
  };
  let mood = document.querySelector('input[name="mood"]:checked').value;
  let page = 0;
  function showNote() {
    const message = document.createElement('span');
    message.textContent = moods[mood].notes[page];
    note.replaceChildren(message);
    text.placeholder = moods[mood].prompt;
  }
  choices.forEach(choice => choice.addEventListener('change', () => {
    if (!choice.checked) return;
    mood = choice.value;
    page = 0;
    showNote();
  }));
  byId('next-note').addEventListener('click', () => {
    page = (page + 1) % moods[mood].notes.length;
    showNote();
  });
  showNote();

  // Preserve legacy entries and keep previous notes out of the page until opened.
  const key = 'capsule_entries';
  const drawer = byId('saved-capsules');
  const count = byId('capsule-count');
  const list = byId('capsule-entries');
  const status = byId('entry-state');
  const save = byId('saveCapsule');
  const unavailable = 'Kapsul belum bisa dibaca. Periksa penyimpanan browser ini. Data lama tidak ditimpa.';

  function read() {
    const entries = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(entries) || entries.some(e => !e || typeof e.text !== 'string')) {
      throw new Error('Kapsul tidak terbaca');
    }
    return entries;
  }

  function render(keepArchive = false) {
    count.textContent = '';
    list.replaceChildren();
    if (!drawer.open) return;
    let entries;
    try {
      entries = read();
    } catch {
      count.textContent = unavailable;
      return;
    }
    if (!entries.length) {
      count.textContent = 'Kapsul masih kosong. Tulis cerita pertamamu di atas, ya.';
      return;
    }
    const active = entries.filter(e => !e.archived).length;
    count.textContent = active ? active + ' catatan' : 'Semua catatan ada di arsip.';
    const archive = document.createElement('details');
    archive.open = keepArchive;
    const summary = document.createElement('summary');
    summary.textContent = 'Arsip (' + (entries.length - active) + ')';
    archive.append(summary);
    entries.forEach((entry, i) => {
      const row = document.createElement('article');
      const author = document.createElement('small');
      const message = document.createElement('p');
      const button = document.createElement('button');
      author.textContent = [entry.name || 'Anonim', entry.date].filter(Boolean).join(' · ');
      message.textContent = entry.text;
      button.type = 'button';
      button.textContent = entry.archived ? 'Pulihkan' : 'Arsipkan';
      button.onclick = async () => {
        if (!entry.archived && !confirm('Arsipkan catatan ini? Kamu bisa memulihkannya nanti.')) return;
        button.disabled = true;
        const updated = await update(current => {
          if (JSON.stringify(current[i]) !== JSON.stringify(entry)) return false;
          current[i].archived = !entry.archived;
          return true;
        });
        if (updated) status.textContent = entry.archived ? 'Catatan sudah dipulihkan.' : 'Catatan masuk ke arsip.';
        button.disabled = false;
        if (drawer.open) {
          render(archive.open);
          drawer.querySelector('summary').focus({ preventScroll: true });
        }
      };
      row.append(author, message, button);
      (entry.archived ? archive : list).append(row);
    });
    if (active < entries.length) list.append(archive);
  }

  // Read inside the write lock so simultaneous saves in two tabs keep both notes.
  async function update(edit) {
    function write() {
      let entries;
      try {
        entries = read();
      } catch {
        status.textContent = unavailable;
        return false;
      }
      if (!edit(entries)) {
        status.textContent = 'Catatan berubah di tab lain. Periksa daftar lagi, ya.';
        return false;
      }
      localStorage.setItem(key, JSON.stringify(entries));
      return true;
    }
    try {
      return navigator.locks ? await navigator.locks.request(key, write) : write();
    } catch {
      status.textContent = 'Belum tersimpan. Periksa ruang dan izin penyimpanan browser, lalu coba lagi.';
      return false;
    }
  }

  drawer.addEventListener('toggle', () => render());
  window.addEventListener('pagehide', () => {
    drawer.open = false;
    render();
  });
  window.addEventListener('storage', event => {
    if (drawer.open && (event.key === key || event.key === null)) render();
  });
  byId('capsule-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    if (!text.value.trim()) {
      status.textContent = 'Tulis dulu cerita yang ingin ayang simpan, ya.';
      text.focus();
      return;
    }
    const entry = {
      text: text.value.trim(),
      name: name.value.trim(),
      date: new Date().toLocaleDateString('id-ID', {dateStyle: 'full'})
    };
    save.disabled = true;
    status.textContent = 'Menyimpan catatan…';
    const saved = await update(entries => {
      entries.unshift(entry);
      return true;
    });
    save.disabled = false;
    if (saved) {
      if (text.value.trim() === entry.text && name.value.trim() === entry.name) {
        text.value = '';
        name.value = '';
      }
      status.textContent = 'Catatan sudah tersimpan di browser ini.';
      render();
    }
  });
});
