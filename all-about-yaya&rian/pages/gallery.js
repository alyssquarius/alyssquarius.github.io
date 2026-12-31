(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const status = byId('galleryStatus');
  const retry = byId('galleryRetry');
  const list = byId('photos-list');
  const archiveView = byId('archiveView');
  const lightbox = byId('lightbox');
  const archiveButton = byId('archiveBtn');
  const play = byId('playMemories');
  const pause = byId('pauseMemories');
  const interval = 5000;
  lightbox.style.setProperty('--interval', interval + 'ms');
  let slideshow = false;
  let timer;
  const preview = byId('previewModal');
  const progress = byId('previewProgress');
  const count = byId('previewCount');
  const submit = byId('uploadBtn');
  const cancel = byId('cancelUpload');
  const close = byId('closePreview');
  const table = 'gallery_photos';
  const bucket = 'photos';
  const localKey = 'yaya-rian:photos:hidden';
  let records = [];
  let photos = [];
  let selectedId = null;
  let archived = false;
  let changing = false;
  let request = 0;
  let refreshTimer;
  let queue = [];
  let uploading = false;
  let stopping = false;

  function notice(message, canRetry = false) {
    status.textContent = message;
    status.hidden = !message;
    retry.hidden = !canRetry;
  }

  if (!window.Album) {
    notice('Galeri belum bisa tersambung. Periksa koneksi, lalu coba lagi.', true);
    retry.onclick = () => location.reload();
    return;
  }
  const sb = Album.client;

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function localArchive() {
    const ids = JSON.parse(localStorage.getItem(localKey) || '[]');
    if (!Array.isArray(ids)) throw new Error('Daftar arsip tidak terbaca');
    return new Set(ids);
  }

  function photoName(photo) {
    const number = records.findIndex(item => item.id === photo.id) + 1;
    return photo.title || photo.caption || 'Foto nomor ' + number;
  }

  function photoCard(photo, index) {
    const card = element('div', 'photo-item');
    const button = element('button', 'polaroid');
    button.dataset.photo = String(photo.id);
    button.setAttribute('aria-label', 'Buka ' + photoName(photo));
    button.onclick = () => {
      selectedId = photo.id;
      showPhoto();
      lightbox.showModal();
    };
    const frame = element('span', 'polaroid-frame');
    if (photo.url) {
      const image = element('img');
      image.alt = photoName(photo);
      image.loading = index < 3 ? 'eager' : 'lazy';
      image.decoding = 'async';
      image.onerror = () => {
        if (!frame.isConnected) return;
        frame.textContent = 'Foto belum bisa dibuka';
        notice('Ada foto yang belum bisa dimuat.', true);
      };
      image.src = photo.url;
      frame.append(image);
    } else {
      frame.textContent = 'Foto belum bisa dibuka';
    }
    button.append(frame, element('span', 'photo-num', 'No. ' + String(index + 1).padStart(2, '0')));
    if (photo.title) button.append(element('span', 'photo-title', photo.title));
    if (photo.caption) button.append(element('span', 'photo-caption-text', photo.caption));
    card.append(button);
    return card;
  }

  function render() {
    let hidden = new Set();
    let warning = '';
    if (!Album.isPrivate()) {
      try { hidden = localArchive(); }
      catch { warning = 'Arsip di perangkat ini belum bisa dibaca.'; }
    }
    const isArchived = p => Boolean(p.archived_at) || hidden.has(p.id);
    photos = records.filter(p => isArchived(p) === archived);
    archiveView.hidden = !archived && !records.some(isArchived);
    archiveView.textContent = archived ? 'Kembali ke galeri' : Album.isPrivate() ? 'Arsip' : 'Foto tersembunyi';
    byId('exhibitTitle').textContent = !archived ? 'Foto-foto gemas kita' : Album.isPrivate() ? 'Arsip kita' : 'Disembunyikan di sini';
    byId('addBtn').hidden = archived;
    play.hidden = archived || photos.filter(p => p.url).length < 2;
    pause.hidden = play.hidden;
    if (play.hidden) setPlayback(false);
    byId('cameraPicker').hidden = archived;
    const failed = photos.some(photo => !photo.url);
    if (failed) warning = 'Ada foto yang belum bisa dimuat.';
    const empty = archived ? 'Tidak ada lagi foto di sini.' : 'Galeri masih kosong. Pilih “Tambah foto” untuk mulai.';
    notice(warning || (photos.length ? '' : empty), Boolean(warning));

    const focused = document.activeElement.dataset.photo;
    list.replaceChildren(...photos.map(photoCard));
    if (focused) {
      const next = Array.from(list.querySelectorAll('button')).find(btn => btn.dataset.photo === focused);
      (next || byId('exhibitTitle')).focus({ preventScroll: true });
    }
    if (lightbox.open && !changing) {
      if (photos.some(photo => photo.id === selectedId)) showPhoto();
      else lightbox.close();
    }
  }

  async function load() {
    const current = ++request;
    clearTimeout(refreshTimer);
    if (!records.length) notice('Memuat foto…');
    retry.disabled = true;
    try {
      const query = sb.from(table).select('*').order('created_at', { ascending: true });
      if (query.abortSignal && typeof AbortSignal.timeout === 'function') {
        query.abortSignal(AbortSignal.timeout(15000));
      }
      const { data, error } = await query;
      if (error || !Array.isArray(data)) throw error;
      const rows = [];
      // Reuse unexpired signed URLs when a realtime update only changes a caption or archive status.
      const known = new Map(records.map(row => [row.src, row]));
      for (let start = 0; start < data.length; start += 8) {
        if (current !== request) return;
        const batch = await Promise.all(data.slice(start, start + 8).map(async row => {
          const old = known.get(row.src);
          if (old?.url && old.validUntil > Date.now()) {
            return { ...row, url: old.url, validUntil: old.validUntil };
          }
          try {
            const url = await Album.mediaUrl(bucket, row.src);
            return { ...row, url, validUntil: Date.now() + 50 * 60 * 1000 };
          } catch {
            return { ...row, url: null };
          }
        }));
        rows.push(...batch);
      }
      if (current !== request) return;
      records = rows;
      render();
    } catch {
      if (current === request) notice('Foto belum bisa dimuat. Periksa koneksi, lalu coba lagi.', true);
    } finally {
      if (current === request) retry.disabled = false;
    }
  }

  function showPhoto() {
    const index = photos.findIndex(photo => photo.id === selectedId);
    const photo = photos[index];
    if (!photo) return;
    const img = byId('lb-img');
    byId('lb-error').textContent = photo.url ? '' : 'Foto belum bisa dibuka. Coba muat ulang galeri.';
    img.hidden = !photo.url;
    img.alt = photoName(photo);
    img.onerror = () => {
      setPlayback(false);
      img.hidden = true;
      byId('lb-error').textContent = 'Foto belum bisa dibuka. Coba muat ulang galeri.';
    };
    if (photo.url) {
      if (img.getAttribute('src') !== photo.url) {
        img.src = photo.url;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          img.animate?.([{opacity:.3}, {opacity:1}],{duration:450, easing:'ease-out'});
        }
      }
    } else {
      img.removeAttribute('src');
      setPlayback(false);
    }
    byId('lb-cap').textContent = [photo.title, photo.caption].filter(Boolean).join('\n');
    byId('lb-counter').textContent = (index + 1) + ' / ' + photos.length;
    byId('prevBtn').disabled = byId('nextBtn').disabled = photos.length < 2;
    archiveButton.textContent = archived ? 'Tampilkan kembali' : Album.isPrivate() ? 'Arsipkan' : 'Sembunyikan di sini';
  }

  function setPlayback(playing) {
    clearTimeout(timer);
    slideshow = playing && lightbox.open && !play.hidden && !document.hidden;
    pause.textContent = slideshow ? 'Jeda tayangan' : 'Putar otomatis';
    lightbox.classList.toggle('playing', slideshow);
    byId('lb-cap').setAttribute('aria-live',slideshow ? 'off' : 'polite');
    if (!slideshow) return;
    const clock = lightbox.querySelector('.slide-clock');
    clock.getAnimations?.({subtree:true}).forEach(animation => { animation.currentTime = 0; });
    timer = setTimeout(() => navigate(1,true), interval);
  }

  function navigate(delta, automatic = false) {
    if (changing || !photos.length || !lightbox.open) return;
    const items = automatic ? photos.filter(p => p.url) : photos;
    if (items.length < 2) return setPlayback(false);
    const i = items.findIndex(p => p.id === selectedId);
    selectedId = items[(i + delta + items.length) % items.length].id;
    showPhoto();
    setPlayback(automatic && slideshow);
  }

  play.onclick = () => {
    const first = photos.find(p => p.url);
    if (play.hidden || !first || changing) return;
    selectedId = first.id;
    showPhoto();
    lightbox.showModal();
    setPlayback(true);
    pause.focus({preventScroll:true});
  };
  pause.onclick = () => setPlayback(!slideshow);
  lightbox.addEventListener('close', () => setPlayback(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPlayback(false); });
  window.addEventListener('pagehide', () => setPlayback(false));

  async function toggleArchive() {
    setPlayback(false);
    const photo = photos.find(p => p.id === selectedId);
    if (!photo || changing) return;
    const privateMode = Album.isPrivate();
    const restoring = archived;
    const action = restoring ? 'Tampilkan kembali' : privateMode ? 'Arsipkan' : 'Sembunyikan';
    const scope = privateMode ? 'di album bersama' : 'hanya di perangkat ini';
    if (!confirm(action + ' “' + photoName(photo) + '” ' + scope + '? Foto asli tetap tersimpan.')) return;
    changing = true;
    pause.disabled = archiveButton.disabled = byId('prevBtn').disabled = byId('nextBtn').disabled = true;
    try {
      if (privateMode) {
        const ok = restoring ? await Album.restore(table, photo.id) : await Album.archive(table, photo.id);
        if (!ok) throw new Error('Perubahan belum tersimpan');
        records = records.map(row => row.id === photo.id ? { ...row, archived_at: restoring ? null : new Date().toISOString() } : row);
      } else {
        const hidden = localArchive();
        if (restoring) hidden.delete(photo.id);
        else hidden.add(photo.id);
        localStorage.setItem(localKey, JSON.stringify([...hidden]));
      }
      const fromPhoto = lightbox.open && selectedId === photo.id;
      if (fromPhoto) lightbox.close();
      render();
      if (fromPhoto) byId('exhibitTitle').focus();
      showToast(restoring ? 'Foto ditampilkan kembali.' : privateMode ? 'Foto masuk ke arsip.' : 'Foto disembunyikan di perangkat ini.');
      if (privateMode) load();
    } catch {
      const message = 'Perubahan belum bisa dipastikan. Coba muat ulang galeri.';
      byId('lb-error').textContent = message;
      notice(message, true);
    } finally {
      changing = false;
      pause.disabled = archiveButton.disabled = false;
      byId('prevBtn').disabled = byId('nextBtn').disabled = photos.length < 2;
    }
  }

  byId('prevBtn').onclick = () => navigate(-1);
  byId('nextBtn').onclick = () => navigate(1);
  byId('closePhoto').onclick = () => lightbox.close();
  lightbox.onclick = e => { if (e.target === lightbox) lightbox.close(); };
  lightbox.onkeydown = e => {
    if (e.key === 'ArrowLeft') navigate(-1);
    if (e.key === 'ArrowRight') navigate(1);
  };
  archiveButton.onclick = toggleArchive;
  archiveView.onclick = () => { archived = !archived; render(); byId('exhibitTitle').focus(); };
  retry.onclick = () => {
    records.forEach(row => row.validUntil = 0);
    load();
  };

  function previewItem(item) {
    const row = element('div', 'preview-item');
    const img = element('img', 'preview-thumb');
    img.src = item.preview;
    img.alt = '';
    const fields = element('div', 'preview-fields');
    fields.append(element('span', 'preview-filename', item.file.name));
    for (const [key, title] of [['title', 'Judul foto'], ['caption', 'Keterangan']]) {
      const label = element('label', '', title + ' (opsional)');
      const input = element('input');
      input.autocomplete = 'off';
      input.value = item[key];
      input.oninput = () => { item[key] = input.value; };
      label.append(input);
      fields.append(label);
    }
    if (item.error) fields.append(element('span', 'issue', item.error));
    const remove = element('button', '', 'Keluarkan dari daftar');
    remove.onclick = () => {
      if (uploading) return;
      queue = queue.filter(other => other !== item);
      URL.revokeObjectURL(item.preview);
      if (!queue.length) preview.close();
      else renderQueue();
    };
    fields.append(remove);
    row.append(img, fields);
    return row;
  }

  function renderQueue(message = '') {
    byId('previewList').replaceChildren(...queue.map(previewItem));
    count.textContent = message || queue.length + ' foto dipilih';
    progress.hidden = true;
    close.setAttribute('aria-label', 'Tutup pratinjau');
    cancel.textContent = 'Batal';
    submit.disabled = false;
    submit.textContent = queue.some(item => item.error) ? 'Coba lagi' : 'Unggah sekarang';
  }

  function collect(files) {
    if (uploading || preview.open) return;
    const images = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (!images.length) {
      if (files.length) showToast('Pilih berkas foto, ya.');
      return;
    }
    queue = images.map(file => ({ file, preview: URL.createObjectURL(file), title: '', caption: '' }));
    renderQueue(images.length < files.length ? images.length + ' foto dipilih. Berkas selain foto dilewati.' : '');
    byId('uploadPrivacy').hidden = Album.isPrivate();
    preview.showModal();
    preview.scrollTop = 0;
  }

  function cancelQueue() {
    if (uploading) {
      stopping = true;
      count.textContent = 'Antrean dihentikan setelah foto ini selesai diproses.';
      cancel.disabled = true;
      return;
    }
    for (const item of queue) URL.revokeObjectURL(item.preview);
    queue = [];
    preview.close();
  }

  async function savePhoto(item) {
    if (!item.stored) {
      const ext = item.file.name.split('.').pop().toLowerCase();
      const name = Date.now() + '_' + crypto.randomUUID() + '.' + (/^[a-z0-9]{1,8}$/.test(ext) ? ext : 'jpg');
      const { error } = await sb.storage.from(bucket).upload(name, item.file, { contentType: item.file.type, upsert: false });
      if (error) throw error;
      item.stored = Album.mediaRef(bucket, name);
    }
    // A lost response may have followed a successful insert. Check before retrying.
    if (item.attempted) {
      const { data, error } = await sb.from(table).select('id').eq('src', item.stored).limit(1);
      if (error || !data) throw error;
      if (data.length) return;
    }
    item.attempted = true;
    const { error } = await sb.from(table).insert({ src: item.stored, title: item.title, caption: item.caption });
    if (error) throw error;
  }

  async function uploadAll() {
    if (uploading || !queue.length) return;
    uploading = true;
    stopping = false;
    submit.disabled = true;
    submit.textContent = 'Mengunggah…';
    cancel.textContent = 'Hentikan antrean';
    close.setAttribute('aria-label', 'Hentikan antrean');
    byId('previewList').querySelectorAll('button,input').forEach(el => el.disabled = true);
    progress.max = queue.length;
    progress.value = 0;
    progress.hidden = false;
    const total = queue.length;
    let saved = 0;
    let failed = 0;
    for (const item of queue) {
      if (stopping) break;
      count.textContent = 'Memproses foto ' + (saved + failed + 1) + ' dari ' + total + '…';
      try {
        await savePhoto(item);
        item.saved = true;
        URL.revokeObjectURL(item.preview);
        saved++;
      } catch {
        item.error = item.stored ? 'Foto sudah diunggah. Coba simpan ke album lagi.' : 'Unggahan belum berhasil. Coba lagi.';
        failed++;
      }
      progress.value = saved + failed;
    }
    queue = queue.filter(item => !item.saved);
    uploading = false;
    cancel.disabled = false;
    const left = total - saved - failed;
    const report = saved + ' dari ' + total + ' foto tersimpan.' + (failed ? ' ' + failed + ' gagal.' : '') + (left ? ' ' + left + ' belum diproses.' : '');
    if (queue.length) {
      renderQueue(report);
      preview.scrollTop = 0;
      submit.focus({ preventScroll: true });
    } else {
      preview.close();
      showToast(report);
    }
    if (saved) load();
  }

  close.onclick = cancel.onclick = cancelQueue;
  preview.oncancel = e => { e.preventDefault(); cancelQueue(); };
  preview.onclick = e => { if (e.target === preview) cancelQueue(); };
  submit.onclick = uploadAll;
  for (const [buttonId, inputId] of [['addBtn', 'file-gallery'], ['cameraPicker', 'file-camera']]) {
    const input = byId(inputId);
    byId(buttonId).onclick = () => input.click();
    input.onchange = () => { collect(input.files); input.value = ''; };
  }
  function canDrop() {
    return !archived && !byId('addBtn').disabled && !lightbox.open && !preview.open && !uploading;
  }
  const stopDrag = () => document.body.classList.remove('dragging');
  document.addEventListener('dragover', event => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    const allowed = canDrop();
    event.dataTransfer.dropEffect = allowed ? 'copy' : 'none';
    document.body.classList.toggle('dragging', allowed);
  });
  document.addEventListener('dragleave', event => {
    if (!event.relatedTarget) stopDrag();
  });
  window.addEventListener('blur', stopDrag);
  document.addEventListener('dragend', stopDrag);
  document.addEventListener('drop', event => {
    stopDrag();
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    if (canDrop()) collect(event.dataTransfer.files);
  });

  Album.ready(() => {
    byId('addBtn').disabled = false;
    byId('cameraPicker').disabled = false;
    load();
    const refresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(load, 300);
    };
    if (typeof sb.channel === 'function') {
      sb.channel('gallery-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
        .subscribe();
    }
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    window.addEventListener('storage', event => { if (event.key === localKey) render(); });
  });
})();
