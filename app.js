(() => {
  const PASS = 'najwan1091';
  const $ = (s) => document.querySelector(s);

  const state = {
    folderStack: [], // [{ id: '', name: 'Folder Utama' }]
    folders: [],
    files: [],
    history: [],
    currentFile: null, // { id, name, buffer }
    folderCache: new Map()
  };

  function getScriptUrl() {
    if (typeof URL_APPS_SCRIPT === 'string' && URL_APPS_SCRIPT.trim()) {
      return URL_APPS_SCRIPT.trim();
    }
    if (window.MY_PDF_CONFIG && window.MY_PDF_CONFIG.APPS_SCRIPT_URL) {
      return String(window.MY_PDF_CONFIG.APPS_SCRIPT_URL).trim();
    }
    return '';
  }

  function setStatus(text = '') {
    const el = $('#statusMsg');
    if (!text) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.textContent = text;
  }

  // Jam & tarikh
  function tick() {
    const n = new Date();
    $('#clock').textContent = n.toLocaleTimeString('ms-MY', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    $('#date').textContent = n.toLocaleDateString('ms-MY', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
  }
  tick();
  setInterval(tick, 1000);

  // Tema terang / gelap
  function applySavedTheme() {
    try {
      const saved = localStorage.getItem('theme');
      if (saved) document.documentElement.dataset.theme = saved;
    } catch (_) {}
  }

  $('#theme').onclick = () => {
    const r = document.documentElement;
    const dark = r.dataset.theme
      ? r.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    r.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', r.dataset.theme); } catch (_) {}
  };

  function iconBtn(id, label, act, cls = '') {
    return `<button class="btn icon ${cls}" type="button" data-act="${act}" aria-label="${label}"><svg><use href="#i-${id}"/></svg></button>`;
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function triggerDownload(name, buffer) {
    if (!buffer) return;
    const blob = new Blob([buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function currentFolderMeta() {
    return state.folderStack[state.folderStack.length - 1] || { id: '', name: 'Folder Utama' };
  }

  async function fetchDriveFolder(folderId = '', force = false) {
    const baseUrl = getScriptUrl();
    if (!baseUrl) {
      setStatus('URL Apps Script belum ditetapkan dalam config.js.');
      return;
    }

    const key = folderId || 'ROOT';
    if (!force && state.folderCache.has(key)) {
      const cached = state.folderCache.get(key);
      state.folders = cached.folders;
      state.files = cached.files;
      drawLists();
      return;
    }

    setStatus('Memuatkan folder Google Drive...');
    try {
      const params = new URLSearchParams({ aksi: 'senarai', pass: PASS });
      if (folderId) params.set('folderId', folderId);

      const res = await fetch(`${baseUrl}?${params.toString()}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || 'Gagal membaca folder Drive.');

      const folders = (json.folders || []).map((f) => ({
        id: f.id,
        name: f.nama,
        folder: true
      }));
      const files = (json.files || []).map((pdf) => ({
        id: pdf.id,
        name: pdf.nama,
        folder: false
      }));

      state.folderCache.set(key, { folders, files });
      state.folders = folders;
      state.files = files;
      setStatus('');
      drawLists();
    } catch (err) {
      setStatus(err && err.message ? err.message : 'Gagal menyambung ke Google Drive.');
      drawLists();
    }
  }

  async function loadHistory() {
    try {
      state.history = await MyPdfDB.getAllRecents();
    } catch (_) {
      state.history = [];
    }
    drawLists();
  }

  function renderFolderList(items) {
    const ul = $('#folders');
    const cur = currentFolderMeta();
    $('#folderHeading').textContent = cur.name || 'Folder Utama';
    $('#folderBack').hidden = state.folderStack.length <= 1;

    if (!items.length) {
      ul.innerHTML = '<li class="empty">Tiada padanan.</li>';
      return;
    }

    ul.replaceChildren(...items.map((item) => {
      const li = document.createElement('li');
      li.className = item.folder ? 'folder' : 'file';
      li.innerHTML =
        '<button class="open" type="button"></button>' +
        (item.folder ? '' : iconBtn('down', 'Muat turun', 'down') + iconBtn('pen', 'Pensel', 'pen'));
      li.querySelector('.open').textContent = item.name;

      li.onclick = async (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const act = btn.dataset.act;

        if (btn.classList.contains('open')) {
          if (item.folder) {
            state.folderStack.push({ id: item.id, name: item.name });
            await fetchDriveFolder(item.id);
          } else {
            await openDriveFile(item, false);
          }
        } else if (act === 'down') {
          const buffer = await ensureFileBuffer(item);
          if (buffer) triggerDownload(item.name, buffer);
        } else if (act === 'pen') {
          await openDriveFile(item, true);
        }
      };

      return li;
    }));
  }

  function renderHistoryList(items) {
    const ul = $('#history');
    if (!items.length) {
      ul.innerHTML = '<li class="empty">Tiada sejarah.</li>';
      return;
    }

    ul.replaceChildren(...items.map((item) => {
      const li = document.createElement('li');
      li.className = 'file';
      li.innerHTML =
        '<button class="open" type="button"></button>' +
        iconBtn('down', 'Muat turun', 'down') +
        iconBtn('pen', 'Pensel', 'pen') +
        iconBtn('del', 'Buang', 'del', 'danger');
      li.querySelector('.open').textContent = item.name;

      li.onclick = async (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const act = btn.dataset.act;

        if (btn.classList.contains('open')) {
          await openHistoryFile(item, false);
        } else if (act === 'down') {
          const stored = await MyPdfDB.getPdfFile(item.id);
          if (stored && stored.data) triggerDownload(item.name, stored.data);
        } else if (act === 'pen') {
          await openHistoryFile(item, true);
        } else if (act === 'del') {
          await MyPdfDB.removeRecent(item.id);
          await loadHistory();
        }
      };

      return li;
    }));
  }

  function drawLists() {
    const q = $('#search').value.trim().toLowerCase();
    const combinedFolders = [...state.folders, ...state.files].filter((f) =>
      f.name.toLowerCase().includes(q)
    );
    const filteredHistory = state.history.filter((h) =>
      h.name.toLowerCase().includes(q)
    );

    renderFolderList(combinedFolders);
    renderHistoryList(filteredHistory);
  }

  async function ensureFileBuffer(fileMeta) {
    const localId = `drive_${fileMeta.id}`;
    const cached = await MyPdfDB.getPdfFile(localId).catch(() => null);
    if (cached && cached.data) return cached.data;

    const baseUrl = getScriptUrl();
    if (!baseUrl) {
      setStatus('URL Apps Script tidak ditemui.');
      return null;
    }

    setStatus(`Memuat turun ${fileMeta.name}...`);
    try {
      const params = new URLSearchParams({
        aksi: 'fail',
        pass: PASS,
        fileId: fileMeta.id
      });
      const res = await fetch(`${baseUrl}?${params.toString()}`);
      const json = await res.json();
      if (!json.ok || !json.base64) {
        throw new Error(json.error || 'Gagal memuat turun fail PDF.');
      }
      const buffer = base64ToArrayBuffer(json.base64);
      await MyPdfDB.savePdfFile(localId, json.nama || fileMeta.name, buffer);
      setStatus('');
      return buffer;
    } catch (err) {
      setStatus(err && err.message ? err.message : 'Gagal memuat turun fail PDF.');
      return null;
    }
  }

  async function showReader(id, name, buffer, openPen = false) {
    state.currentFile = { id, name, buffer };
    $('#title').textContent = name;
    $('#home').hidden = true;
    $('#reader').hidden = false;
    setPen(false);
    scrollTo(0, 0);

    await MyPdfDB.upsertRecent({
      id,
      name,
      lastPage: 1,
      lastOpened: Date.now()
    });
    await loadHistory();

    try {
      await PdfViewer.renderAllPages(buffer, $('#pages'));
    } catch (err) {
      $('#pages').innerHTML = `<div class="page">${err.message || 'Gagal memaparkan PDF.'}</div>`;
    }

    if (openPen) setPen(true);
    document.dispatchEvent(new CustomEvent('mypdf', { detail: { action: 'open', name } }));
  }

  async function openDriveFile(fileMeta, openPen) {
    const buffer = await ensureFileBuffer(fileMeta);
    if (!buffer) return;
    await showReader(`drive_${fileMeta.id}`, fileMeta.name, buffer, openPen);
  }

  async function openHistoryFile(item, openPen) {
    const stored = await MyPdfDB.getPdfFile(item.id).catch(() => null);
    if (!stored || !stored.data) {
      setStatus('Fail tidak ditemui dalam storan tempatan. Pilih semula daripada folder.');
      return;
    }
    await showReader(item.id, item.name, stored.data, openPen);
  }

  function setPen(on) {
    const btn = $('#reader [data-act=pen]');
    btn.setAttribute('aria-pressed', String(on));
    document.dispatchEvent(
      new CustomEvent('mypdf', {
        detail: { action: on ? 'pen' : 'pen-off', name: $('#title').textContent }
      })
    );
  }

  $('#folderBack').onclick = async () => {
    if (state.folderStack.length <= 1) return;
    state.folderStack.pop();
    await fetchDriveFolder(currentFolderMeta().id);
  };

  $('#clearHistory').onclick = async () => {
    await MyPdfDB.clearAllRecents();
    await loadHistory();
  };

  $('#back').onclick = () => {
    $('#reader').hidden = true;
    $('#home').hidden = false;
  };

  $('#reader .bar').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !state.currentFile) return;
    const act = b.dataset.act;

    if (act === 'pen') {
      setPen(b.getAttribute('aria-pressed') !== 'true');
    } else if (act === 'down') {
      triggerDownload(state.currentFile.name, state.currentFile.buffer);
    } else if (act === 'del') {
      await MyPdfDB.removeRecent(state.currentFile.id);
      await loadHistory();
      $('#back').click();
    }
    document.dispatchEvent(
      new CustomEvent('mypdf', { detail: { action: act, name: state.currentFile.name } })
    );
  });

  $('#search').oninput = drawLists;

  applySavedTheme();
  state.folderStack = [{ id: '', name: 'Folder Utama' }];
  loadHistory();
  fetchDriveFolder('');
})();
