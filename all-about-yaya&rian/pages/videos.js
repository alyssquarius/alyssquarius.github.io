(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const sb = Album.client;
  const film = byId('film');
  const videoView = byId('video-view');
  const localFiles = byId('local-videos');
  const localList = byId('local-list');
  const clearLocal = byId('clear-local');
  const localStatus = byId('local-status');
  let localUrl = null;
  const table = 'theater_videos';
  const bucket = 'videos';
  const screen = byId('theater-screen');
  const list = byId('playlist');
  const status = byId('playlist-status');
  const retry = byId('retry');
  const queue = [];
  const fileInput = byId('file-input');
  const zone = byId('upload-zone');
  const name = byId('inp-name');
  const caption = byId('inp-caption');
  const submit = byId('upload');
  const stop = byId('stop');
  const progress = byId('upload-status');
  let selectedId = null, playbackRequest = 0, loadRequest = 0;
  let uploading = false, stopping = false, archiving = false;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function clearPlayer() {
    playbackRequest++;
    selectedId = null;
    const player = screen.querySelector('video');
    if (player) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = null;
    screen.replaceChildren();
    for (const group of [list, localList]) {
      group.querySelector('[aria-current]')?.removeAttribute('aria-current');
    }
  }

  function backToFilm() {
    clearPlayer();
    videoView.hidden = true;
    film.hidden = false;
    AlbumFilm.resize();
  }

  // Local files stay in memory. Only shared media uses Supabase URLs.
  async function play(row, button, local = false) {
    if (!local && !Album.isPrivate()) return;
    clearPlayer();
    AlbumFilm.pause();
    film.hidden = true;
    videoView.hidden = false;
    byId('current-title').textContent = row.name || 'Video';
    screen.replaceChildren(element('p','Menyiapkan video…'));
    const request = playbackRequest;
    if (!local) selectedId = row.id;
    button.setAttribute('aria-current','true');
    const failed = () => {
      if (request !== playbackRequest) return;
      clearPlayer();
      screen.replaceChildren(element('p', local
        ? 'Video ini belum bisa diputar di browser. Coba berkas lain, ya.'
        : 'Video belum bisa diputar. Pilih lagi di daftar putar untuk mencoba ulang.'));
      byId('back-film').focus({preventScroll:true});
    };
    try {
      if (local) localUrl = URL.createObjectURL(row);
      const url = local ? localUrl : await Album.mediaUrl(bucket, row.src);
      if (request !== playbackRequest) return;
      const player = element('video');
      player.controls = true;
      player.playsInline = true;
      player.setAttribute('aria-label', row.name || 'Video');
      player.onerror = failed;
      player.src = url;
      screen.replaceChildren(player);
      videoView.scrollIntoView({ block: 'nearest' });
      player.focus({ preventScroll: true });
      player.play().catch(() => {
        if (request === playbackRequest) showToast('Tekan putar di layar video.');
      });
    } catch {
      failed();
    }
  }

  function setupLocal() {
    const picker = byId('pick-local');
    byId('back-film').onclick = () => {
      backToFilm();
      byId('film-toggle').focus();
    };
    picker.onclick = () => localFiles.click();
    localFiles.onchange = () => {
      const files = Array.from(localFiles.files);
      localFiles.value = '';
      if (!files.length) return;
      const usable = files.filter(file => file.size && file.type.startsWith('video/'));
      for (const file of usable) {
        const li = element('li');
        const action = element('button', file.name);
        action.className = 'track';
        action.setAttribute('aria-label', 'Putar ' + file.name);
        action.onclick = () => play(file, action, true);
        li.append(action);
        localList.append(li);
      }
      clearLocal.hidden = !localList.childElementCount;
      localStatus.textContent = (usable.length ? 'Pilih judul untuk memutar. Daftar ini hilang saat halaman dimuat ulang.' : '')
        + (files.length > usable.length ? ' Berkas kosong atau selain video dilewati.' : '');
    };
    clearLocal.onclick = () => {
      if (localUrl) backToFilm();
      localList.replaceChildren();
      clearLocal.hidden = true;
      localStatus.textContent = 'Daftar dikosongkan. Berkas asli tetap ada di perangkatmu.';
      picker.focus({preventScroll:true});
    };
    window.addEventListener('pagehide', () => { if (!videoView.hidden) backToFilm(); });
  }

  async function toggleArchive(row, button) {
    if (archiving) return;
    const restore = Boolean(row.archived_at);
    const action = restore ? 'Kembalikan' : 'Arsipkan';
    const detail = restore ? 'Video akan muncul lagi di daftar putar.' : 'Kamu bisa mengembalikannya dari arsip.';
    if (!confirm(action + ' “' + (row.name || 'Video') + '”? ' + detail)) return;
    archiving = true;
    button.disabled = true;
    try {
      const result = restore ? await Album.restore(table, row.id) : await Album.archive(table, row.id);
      if (!result) throw new Error('Perubahan belum tersimpan');
      if (!restore && row.id === selectedId) backToFilm();
      showToast(restore ? 'Video kembali ke daftar putar.' : 'Video tersimpan di arsip.');
    } catch {
      showToast('Perubahan belum bisa dipastikan. Periksa kembali daftar video.');
    } finally {
      archiving = false;
      button.disabled = false;
      await load();
      if (!button.isConnected) byId('playlist-title').focus({ preventScroll: true });
    }
  }

  function track(row) {
    const item = element('li');
    const title = row.name || 'Video';
    const info = element('span', title);
    if (row.caption) info.append(element('small', row.caption));
    if (row.archived_at) {
      info.className = 'file-label';
      item.append(info);
    } else {
      const button = element('button');
      button.className = 'track';
      button.append(info);
      button.setAttribute('aria-label', 'Putar ' + title);
      if (row.id === selectedId) button.setAttribute('aria-current', 'true');
      button.onclick = () => play(row, button);
      item.append(button);
    }
    const action = element('button', row.archived_at ? 'Kembalikan' : 'Arsipkan');
    action.setAttribute('aria-label', action.textContent + ' ' + title);
    action.onclick = () => toggleArchive(row, action);
    item.append(action);
    return item;
  }

  async function load() {
    const request = ++loadRequest;
    retry.hidden = true;
    status.textContent = 'Memuat video…';
    try {
      const { data, error } = await sb.from(table).select('*').order('created_at', { ascending: true });
      if (request !== loadRequest) return;
      if (error || !data) throw error;
      const active = data.filter(row => !row.archived_at);
      const archived = data.filter(row => row.archived_at);
      if (selectedId !== null && !active.some(row => row.id === selectedId)) backToFilm();
      list.replaceChildren(...active.map(track));
      byId('archived-videos').replaceChildren(...archived.map(track));
      byId('archive').hidden = !archived.length;
      byId('archive-summary').textContent = 'Arsip video (' + archived.length + ')';
      status.textContent = active.length ? '' : 'Belum ada video di daftar putar.';
    } catch {
      if (request !== loadRequest) return;
      status.textContent = 'Periksa koneksi dan coba muat lagi.';
      retry.hidden = false;
    }
  }

  function renderQueue() {
    byId('queue').replaceChildren(...queue.map(item => {
      const li = element('li');
      const label = element('span', item.file.name);
      label.className = 'file-label';
      if (item.error) {
        const message = element('p', item.error);
        message.className = 'issue';
        label.append(message);
      }
      const remove = element('button', 'Keluarkan');
      remove.disabled = uploading;
      remove.setAttribute('aria-label', 'Keluarkan ' + item.file.name + ' dari antrean');
      remove.onclick = () => {
        if (uploading) return;
        queue.splice(queue.indexOf(item), 1);
        progress.textContent = queue.length ? queue.length + ' video dipilih.' : '';
        renderQueue();
      };
      li.append(label, remove);
      return li;
    }));
    for (const input of [fileInput, name, caption]) input.disabled = uploading;
    submit.disabled = uploading || !queue.length;
    submit.textContent = uploading ? 'Mengunggah…' : queue.some(item => item.error) ? 'Coba lagi' : 'Unggah video';
    stop.hidden = !uploading;
    stop.disabled = stopping;
  }

  function collect(files) {
    if (uploading) return;
    let skipped = 0;
    for (const file of files) {
      if (!file.type.startsWith('video/') || !file.size) { skipped++; continue; }
      queue.push({ file });
    }
    progress.textContent = queue.length + ' video dipilih.' + (skipped ? ' Berkas kosong atau selain video dilewati.' : '');
    renderQueue();
  }

  async function save(item) {
    if (!item.src) {
      const suffix = item.file.name.match(/\.[a-z0-9]{1,8}$/i)?.[0].toLowerCase() || '';
      const key = Date.now() + '_' + crypto.randomUUID() + suffix;
      const { error } = await sb.storage.from(bucket).upload(key, item.file, {
        contentType: item.file.type, upsert: false
      });
      if (error) throw error;
      item.src = Album.mediaRef(bucket, key);
    } else {
      // A lost insert response may have followed a successful write.
      const { data, error } = await sb.from(table).select('id').eq('src', item.src).limit(1);
      if (error || !data) throw error;
      if (data.length) return;
    }
    const { error } = await sb.from(table).insert({
      src: item.src, name: name.value.trim() || item.file.name, caption: caption.value.trim()
    });
    if (error) throw error;
  }

  async function uploadAll() {
    if (uploading || !queue.length) return;
    uploading = true;
    stopping = false;
    renderQueue();
    stop.focus({ preventScroll: true });
    const total = queue.length;
    let saved = 0, failed = 0;
    for (const item of [...queue]) {
      if (stopping) break;
      progress.textContent = 'Memproses video ' + (saved + failed + 1) + ' dari ' + total + '…';
      try {
        await save(item);
        queue.splice(queue.indexOf(item), 1);
        saved++;
      } catch {
        item.error = item.src ? 'Berkas sudah diunggah. Coba simpan ke daftar lagi.' : 'Unggahan gagal. Coba lagi.';
        failed++;
      }
    }
    const remaining = total - saved - failed;
    progress.textContent = saved + ' dari ' + total + ' video tersimpan.'
      + (failed ? ' ' + failed + ' gagal.' : '') + (remaining ? ' ' + remaining + ' belum diproses.' : '');
    if (!queue.length) name.value = caption.value = '';
    uploading = false;
    renderQueue();
    if (saved) await load();
  }

  Album.ready(() => {
    AlbumFilm.init();
    setupLocal();
    if (!Album.isPrivate()) return;
    byId('shared-videos').hidden = false;
    fileInput.onchange = () => { collect(fileInput.files); fileInput.value = ''; };
    zone.ondragover = event => { event.preventDefault(); if (!uploading) zone.classList.add('dragging'); };
    zone.ondragleave = () => zone.classList.remove('dragging');
    zone.ondrop = event => {
      event.preventDefault();
      zone.classList.remove('dragging');
      collect(event.dataTransfer.files);
    };
    submit.onclick = uploadAll;
    stop.onclick = () => {
      stopping = true;
      stop.disabled = true;
      progress.textContent = 'Antrean berhenti setelah video ini selesai diproses.';
    };
    retry.onclick = load;
    load();
    if (typeof sb.channel !== 'function') return;
    let refresh;
    sb.channel('theater-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        clearTimeout(refresh);
        refresh = setTimeout(load, 300);
      })
      .subscribe();
  });
})();
