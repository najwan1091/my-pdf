(() => {
  const THEME_KEY = 'my_pdf_theme';
  const DRIVE_PASS = 'najwan1091';

  const els = {
    btnOpenLocal: document.getElementById('btnOpenLocal'),
    fileInputLocal: document.getElementById('fileInputLocal'),
    btnTheme: document.getElementById('btnTheme'),
    driveTitle: document.getElementById('driveTitle'),
    btnDriveRoot: document.getElementById('btnDriveRoot'),
    btnDriveRefresh: document.getElementById('btnDriveRefresh'),
    driveSearchInput: document.getElementById('driveSearchInput'),
    driveList: document.getElementById('driveList'),
    btnClearRecents: document.getElementById('btnClearRecents'),
    recentList: document.getElementById('recentList'),
    btnPrevPage: document.getElementById('btnPrevPage'),
    btnNextPage: document.getElementById('btnNextPage'),
    pageInfo: document.getElementById('pageInfo'),
    btnZoomOut: document.getElementById('btnZoomOut'),
    btnZoomIn: document.getElementById('btnZoomIn'),
    btnFitWidth: document.getElementById('btnFitWidth'),
    zoomInfo: document.getElementById('zoomInfo'),
    statusBanner: document.getElementById('statusBanner'),
    statusText: document.getElementById('statusText'),
    btnRetry: document.getElementById('btnRetry'),
    placeholderState: document.getElementById('placeholderState'),
    pdfCanvas: document.getElementById('pdfCanvas'),
    canvasStage: document.getElementById('canvasStage')
  };

  let activeDocId = null;
  let activeDocName = '';
  let currentFolderId = '';
  let lastAction = null;
  let recentsCache = [];

  function getScriptUrl() {
    if (typeof URL_APPS_SCRIPT === 'string' && URL_APPS_SCRIPT.trim()) {
      return URL_APPS_SCRIPT.trim();
    }
    if (window.MY_PDF_CONFIG && window.MY_PDF_CONFIG.APPS_SCRIPT_URL) {
      return String(window.MY_PDF_CONFIG.APPS_SCRIPT_URL).trim();
    }
    return '';
  }

  function showStatus(msg, { isError = true, retryFn = null } = {}) {
    els.statusText.textContent = msg;
    els.statusBanner.classList.toggle('info', !isError);
    els.statusBanner.classList.remove('hidden');
    lastAction = retryFn;
    els.btnRetry.classList.toggle('hidden', typeof retryFn !== 'function');
  }

  function hideStatus() {
    els.statusBanner.classList.add('hidden');
    lastAction = null;
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.body.classList.toggle('dark', isDark);
    els.btnTheme.textContent = isDark ? 'Terang' : 'Gelap';
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch (_) {}
  }

  function updateControls(renderInfo = null) {
    const st = PdfViewer.getState();
    els.btnPrevPage.disabled = !st.hasDoc || st.currentPage <= 1;
    els.btnNextPage.disabled = !st.hasDoc || st.currentPage >= st.totalPages;
    els.btnZoomOut.disabled = !st.hasDoc;
    els.btnZoomIn.disabled = !st.hasDoc;
    els.btnFitWidth.disabled = !st.hasDoc;

    if (!st.hasDoc) {
      els.pageInfo.textContent = '0 / 0';
      els.zoomInfo.textContent = '100%';
      return;
    }

    els.pageInfo.textContent = `${st.currentPage} / ${st.totalPages}`;
    if (renderInfo && typeof renderInfo.zoomPercent === 'number') {
      els.zoomInfo.textContent = `${renderInfo.zoomPercent}%`;
    } else {
      els.zoomInfo.textContent = `${Math.round(st.zoomScale * 100)}%`;
    }
  }

  function renderDriveUI(data) {
    els.driveList.innerHTML = '';
    els.driveTitle.textContent = data.namaFolder || 'Google Drive';
    els.btnDriveRoot.disabled = Boolean(data.diFolderUtama);

    const folders = Array.isArray(data.folders) ? data.folders : [];
    const files = Array.isArray(data.files) ? data.files : [];

    if (!folders.length && !files.length) {
      const p = document.createElement('p');
      p.className = 'empty-msg';
      p.textContent = 'Tiada folder atau PDF ditemui.';
      els.driveList.appendChild(p);
      return;
    }

    folders.forEach((f) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'drive-item folder';

      const badge = document.createElement('span');
      badge.className = 'drive-badge';
      badge.textContent = 'Folder';

      const label = document.createElement('span');
      label.textContent = f.nama;

      btn.appendChild(badge);
      btn.appendChild(label);
      btn.addEventListener('click', () => loadDriveFolder(f.id));
      els.driveList.appendChild(btn);
    });

    files.forEach((pdf) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'drive-item';

      const badge = document.createElement('span');
      badge.className = 'drive-badge';
      badge.textContent = 'PDF';

      const label = document.createElement('span');
      label.textContent = pdf.nama;

      btn.appendChild(badge);
      btn.appendChild(label);
      btn.addEventListener('click', () => openDrivePdf(pdf));
      els.driveList.appendChild(btn);
    });
  }

  async function loadDriveFolder(folderId = '') {
    const baseUrl = getScriptUrl();
    if (!baseUrl) {
      els.driveList.innerHTML = '<p class="empty-msg">URL Apps Script belum ditetapkan.</p>';
      return;
    }

    const runList = async () => {
      els.driveList.innerHTML = '<p class="empty-msg">Sedang memuatkan...</p>';
      try {
        const params = new URLSearchParams({
          aksi: 'senarai',
          pass: DRIVE_PASS
        });
        if (folderId) params.set('folderId', folderId);
        const cari = (els.driveSearchInput.value || '').trim();
        if (cari) params.set('cari', cari);

        const res = await fetch(`${baseUrl}?${params.toString()}`);
        const json = await res.json();
        if (!json.ok) {
          throw new Error(json.error || 'Gagal memuatkan senarai Drive.');
        }

        currentFolderId = json.folderId || folderId;
        renderDriveUI(json);
      } catch (err) {
        els.driveList.innerHTML = '';
        const p = document.createElement('p');
        p.className = 'empty-msg';
        p.textContent = err && err.message ? err.message : 'Gagal sambung ke Google Drive.';
        els.driveList.appendChild(p);
        showStatus(p.textContent, { isError: true, retryFn: runList });
      }
    };

    await runList();
  }

  function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  async function openDrivePdf(pdf) {
    const id = `drive_${pdf.id}`;
    const existingRecent = recentsCache.find((r) => r.id === id);

    try {
      const cached = await MyPdfDB.getPdfFile(id);
      if (cached && cached.data) {
        await loadPdfBuffer({
          id,
          name: pdf.nama,
          arrayBuffer: cached.data,
          startPage: (existingRecent && existingRecent.lastPage) || 1
        });
        return;
      }
    } catch (_) {}

    const baseUrl = getScriptUrl();
    if (!baseUrl) {
      showStatus('URL Apps Script tidak ditemui.', { isError: true });
      return;
    }

    const runDownload = async () => {
      hideStatus();
      showStatus(`Memuat turun ${pdf.nama} dari Drive...`, { isError: false });
      try {
        const params = new URLSearchParams({
          aksi: 'fail',
          pass: DRIVE_PASS,
          fileId: pdf.id
        });
        const res = await fetch(`${baseUrl}?${params.toString()}`);
        const json = await res.json();
        if (!json.ok || !json.base64) {
          throw new Error(json.error || 'Gagal memuat turun fail PDF.');
        }
        const buffer = base64ToArrayBuffer(json.base64);
        await loadPdfBuffer({
          id,
          name: json.nama || pdf.nama,
          arrayBuffer: buffer,
          startPage: (existingRecent && existingRecent.lastPage) || 1
        });
      } catch (err) {
        showStatus(err && err.message ? err.message : 'Gagal membuka PDF dari Drive.', {
          isError: true,
          retryFn: runDownload
        });
      }
    };

    await runDownload();
  }

  function renderRecentsUI() {
    els.recentList.innerHTML = '';
    if (!recentsCache.length) {
      const p = document.createElement('p');
      p.className = 'empty-msg';
      p.textContent = 'Belum ada PDF dibuka.';
      els.recentList.appendChild(p);
      return;
    }

    recentsCache.forEach((item) => {
      const wrap = document.createElement('div');
      wrap.className = 'recent-item' + (item.id === activeDocId ? ' active' : '');

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'recent-open';
      openBtn.textContent = `${item.name} (Hal. ${item.lastPage || 1})`;
      openBtn.title = item.name;
      openBtn.addEventListener('click', () => openFromRecent(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'recent-remove';
      delBtn.setAttribute('aria-label', `Buang ${item.name}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await handleRemoveRecent(item.id);
      });

      wrap.appendChild(openBtn);
      wrap.appendChild(delBtn);
      els.recentList.appendChild(wrap);
    });
  }

  async function refreshRecents() {
    recentsCache = await MyPdfDB.getAllRecents();
    renderRecentsUI();
  }

  async function saveCurrentPageProgress() {
    if (!activeDocId) return;
    const st = PdfViewer.getState();
    if (!st.hasDoc) return;

    const existing = recentsCache.find((r) => r.id === activeDocId);
    const updated = {
      id: activeDocId,
      name: activeDocName || (existing && existing.name) || 'Dokumen.pdf',
      lastPage: st.currentPage,
      totalPages: st.totalPages,
      lastOpened: Date.now()
    };
    await MyPdfDB.upsertRecent(updated);
    recentsCache = await MyPdfDB.getAllRecents();
    renderRecentsUI();
  }

  async function renderCurrentPage() {
    const info = await PdfViewer.renderPage(els.pdfCanvas, els.canvasStage);
    updateControls(info);
    await saveCurrentPageProgress();
  }

  async function loadPdfBuffer({ id, name, arrayBuffer, startPage = 1 }) {
    hideStatus();
    showStatus('Sedang memuatkan PDF...', { isError: false });

    try {
      await MyPdfDB.savePdfFile(id, name, arrayBuffer);
      const docMeta = await PdfViewer.loadDocument(arrayBuffer, startPage);

      activeDocId = id;
      activeDocName = name;
      els.placeholderState.classList.add('hidden');
      els.pdfCanvas.classList.remove('hidden');

      await MyPdfDB.upsertRecent({
        id,
        name,
        lastPage: docMeta.currentPage,
        totalPages: docMeta.totalPages,
        lastOpened: Date.now()
      });
      await refreshRecents();

      hideStatus();
      await renderCurrentPage();
    } catch (err) {
      updateControls();
      showStatus(err && err.message ? err.message : 'Gagal membuka fail PDF.', {
        isError: true,
        retryFn: () => loadPdfBuffer({ id, name, arrayBuffer, startPage })
      });
    }
  }

  async function handleLocalFile(file) {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      showStatus('Sila pilih fail PDF (.pdf) sahaja.', { isError: true });
      return;
    }

    const runRead = async () => {
      hideStatus();
      showStatus('Sedang membaca fail dari peranti...', { isError: false });
      try {
        const buffer = await file.arrayBuffer();
        const id = `local_${file.name}_${file.size}`;
        const existing = recentsCache.find((r) => r.id === id);
        await loadPdfBuffer({
          id,
          name: file.name,
          arrayBuffer: buffer,
          startPage: (existing && existing.lastPage) || 1
        });
      } catch (err) {
        showStatus('Gagal membaca fail dari peranti. Sila cuba lagi.', {
          isError: true,
          retryFn: runRead
        });
      }
    };

    await runRead();
  }

  async function openFromRecent(item) {
    const runOpen = async () => {
      hideStatus();
      showStatus('Membuka fail daripada senarai terkini...', { isError: false });
      try {
        const stored = await MyPdfDB.getPdfFile(item.id);
        if (!stored || !stored.data) {
          showStatus('Salinan PDF tempatan tidak dijumpai. Sila buka semula fail.', {
            isError: true
          });
          return;
        }
        await loadPdfBuffer({
          id: item.id,
          name: item.name,
          arrayBuffer: stored.data,
          startPage: item.lastPage || 1
        });
      } catch (err) {
        showStatus('Ralat membuka fail terkini.', {
          isError: true,
          retryFn: runOpen
        });
      }
    };

    await runOpen();
  }

  async function handleRemoveRecent(id) {
    try {
      await MyPdfDB.removeRecent(id);
      if (activeDocId === id) {
        activeDocId = null;
        activeDocName = '';
        els.pdfCanvas.classList.add('hidden');
        els.placeholderState.classList.remove('hidden');
        updateControls();
      }
      await refreshRecents();
    } catch (err) {
      showStatus('Gagal membuang fail daripada senarai.', { isError: true });
    }
  }

  function bindEvents() {
    els.btnOpenLocal.addEventListener('click', () => {
      els.fileInputLocal.value = '';
      els.fileInputLocal.click();
    });

    els.fileInputLocal.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleLocalFile(file);
    });

    els.btnTheme.addEventListener('click', () => {
      const isDark = document.body.classList.contains('dark');
      applyTheme(isDark ? 'light' : 'dark');
    });

    els.btnDriveRoot.addEventListener('click', () => loadDriveFolder(''));
    els.btnDriveRefresh.addEventListener('click', () => loadDriveFolder(currentFolderId));

    let searchTimer = null;
    els.driveSearchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        loadDriveFolder(currentFolderId);
      }, 250);
    });

    els.btnClearRecents.addEventListener('click', async () => {
      try {
        await MyPdfDB.clearAllRecents();
        activeDocId = null;
        activeDocName = '';
        els.pdfCanvas.classList.add('hidden');
        els.placeholderState.classList.remove('hidden');
        updateControls();
        await refreshRecents();
      } catch (err) {
        showStatus('Gagal mengosongkan senarai terkini.', { isError: true });
      }
    });

    els.btnPrevPage.addEventListener('click', async () => {
      PdfViewer.prevPage();
      await renderCurrentPage();
    });

    els.btnNextPage.addEventListener('click', async () => {
      PdfViewer.nextPage();
      await renderCurrentPage();
    });

    els.btnZoomIn.addEventListener('click', async () => {
      PdfViewer.zoomIn();
      await renderCurrentPage();
    });

    els.btnZoomOut.addEventListener('click', async () => {
      PdfViewer.zoomOut();
      await renderCurrentPage();
    });

    els.btnFitWidth.addEventListener('click', async () => {
      PdfViewer.resetFitWidth();
      await renderCurrentPage();
    });

    els.btnRetry.addEventListener('click', () => {
      if (typeof lastAction === 'function') {
        lastAction();
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (!PdfViewer.getState().hasDoc) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        renderCurrentPage().catch(() => {});
      }, 150);
    });
  }

  async function init() {
    try {
      const savedTheme = localStorage.getItem(THEME_KEY);
      applyTheme(savedTheme === 'dark' ? 'dark' : 'light');
    } catch (_) {

      applyTheme('light');
    }

    updateControls();
    bindEvents();

    try {
      await refreshRecents();
    } catch (err) {
      showStatus('Storan tempatan tidak dapat diakses buat sementara waktu.', {
        isError: true,
        retryFn: refreshRecents
      });
    }

    await loadDriveFolder('');
  }

  init();
})();
