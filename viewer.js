const PdfViewer = (() => {
  let pdfDoc = null;
  let renderGen = 0;

  function initPdfJs() {
    if (!window.pdfjsLib) {
      throw new Error('Pustaka PDF.js gagal dimuatkan.');
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  async function renderAllPages(arrayBuffer, containerEl) {
    initPdfJs();
    const gen = ++renderGen;

    if (pdfDoc && typeof pdfDoc.destroy === 'function') {
      try { await pdfDoc.destroy(); } catch (_) {}
      pdfDoc = null;
    }

    containerEl.innerHTML = '';
    const loadingTask = window.pdfjsLib.getDocument({
      data: arrayBuffer.slice(0),
      isEvalSupported: false
    });

    pdfDoc = await loadingTask.promise;
    const total = pdfDoc.numPages || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let pageNum = 1; pageNum <= total; pageNum++) {
      if (gen !== renderGen) return;
      const page = await pdfDoc.getPage(pageNum);
      if (gen !== renderGen) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const targetWidth = Math.max(240, containerEl.clientWidth || window.innerWidth - 24);
      const scale = Math.max(0.5, Math.min(3, targetWidth / baseViewport.width));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      containerEl.appendChild(canvas);

      await page.render({ canvasContext: ctx, viewport }).promise;
    }
  }

  return { renderAllPages };
})();
