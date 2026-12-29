// Preserve the browser's existing entries, including older records without an archive flag.
Album.ready(() => {
  const key = 'capsule_entries';
  const byId = id => document.getElementById(id);
  const list = byId('capsule-entries');
  const text = byId('capsule-text');
  const name = byId('capsule-name');
  const save = byId('saveCapsule');
  function read() {
    const entries = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(entries)) throw new Error('Kapsul tidak terbaca');
    return entries;
  }
  function update(edit) {
    try {
      const entries = read();
      edit(entries);
      localStorage.setItem(key, JSON.stringify(entries));
      render();
      return true;
    } catch {
      showToast('Kapsul belum bisa diperbarui. Muat ulang dulu, ya.');
      return false;
    }
  }
  function render() {
    const entries = read();
    list.replaceChildren();
    byId('capsule-count').textContent = entries.filter(e => !e.archived).length+' pesan';
    if (!entries.length) list.textContent = 'Belum ada pesan tersimpan di perangkat ini.';
    const archive = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Arsip di perangkat ini';
    archive.append(summary);
    entries.forEach((entry,i) => {
      const row = document.createElement('article');
      const author = document.createElement('small');
      const message = document.createElement('p');
      const button = document.createElement('button');
      author.textContent = (entry.name || 'Anonim')+' · '+entry.date;
      message.textContent = entry.text;
      button.textContent = entry.archived ? 'Pulihkan' : 'Arsipkan';
      button.onclick = () => {
        if (!entry.archived && !confirm('Arsipkan pesan ini? Kamu bisa memulihkannya nanti.')) return;
        update(current => {
          if (JSON.stringify(current[i]) !== JSON.stringify(entry)) throw new Error('Kapsul berubah');
          current[i].archived = !entry.archived;
        });
      };
      row.append(author,message,button);
      (entry.archived ? archive : list).append(row);
    });
    if (archive.childElementCount>1) list.append(archive);
  }
  save.onclick = () => {
    if (!text.value.trim()) { text.focus(); return; }
    const entry = {
      text:text.value.trim(), name:name.value.trim(),
      date:new Date().toLocaleDateString('id-ID',{dateStyle:'full'})
    };
    if (update(entries => entries.unshift(entry))) {
      text.value='';
      showToast('Pesan tersimpan di perangkat ini.');
    }
  };
  try { render(); } catch {
    save.disabled = true;
    list.textContent = 'Kapsul belum terbaca. Data lama tidak ditimpa.';
  }
});
