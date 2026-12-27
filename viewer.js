const PdfViewer = (() => {
  let pdfDoc = null;
  let currentPage = 1;
  let totalPages = 0;
  let zoomScale = 1.0;
  let fitWidthMode = true;
  let renderTask = null;

  function initPdfJs() {
    if (!window.pdfjsLib) {
      throw new Error('Pustaka PDF.js gagal dimuatkan.');
    }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  async function loadDocument(arrayBuffer, startPage = 1) {
    initPdfJs();
    if (renderTask && typeof renderTask.cancel === 'function') {
      try { renderTask.cancel(); } catch (_) {}
      renderTask = null;
    }
    if (pdfDoc && typeof pdfDoc.destroy === 'function') {
      try { await pdfDoc.destroy(); } catch (_) {}
    }

    const copy = arrayBuffer.slice(0);
    const loadingTask = window.pdfjsLib.getDocument({
      data: copy,
      isEvalSupported: false
    });

    pdfDoc = await loadingTask.promise;
    totalPages = pdfDoc.numPages || 1;
    currentPage = Math.min(Math.max(1, Number(startPage) || 1), totalPages);
    fitWidthMode = true;
    zoomScale = 1.0;

    return { totalPages, currentPage };
  }

  async function renderPage(canvas, stageEl, pageNum = currentPage) {
    if (!pdfDoc) return null;
    currentPage = Math.min(Math.max(1, Number(pageNum) || 1), totalPages);

    if (renderTask && typeof renderTask.cancel === 'function') {
      try { renderTask.cancel(); } catch (_) {}
    }

    const page = await pdfDoc.getPage(currentPage);
    const unscaledViewport = page.getViewport({ scale: 1 });

    const availableWidth = Math.max(240, (stageEl.clientWidth || window.innerWidth) - 24);
    const computedScale = fitWidthMode
      ? (availableWidth / unscaledViewport.width) * zoomScale
      : zoomScale;

    const finalScale = Math.max(0.4, Math.min(4.0, computedScale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: finalScale });

    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderTask = page.render({
      canvasContext: ctx,
      viewport
    });

    try {
      await renderTask.promise;
    } catch (err) {
      if (err && err.name === 'RenderingCancelledException') {
        return null;
      }
      throw err;
    }

    return {
      currentPage,
      totalPages,
      zoomPercent: Math.round(finalScale * 100)
    };
  }

  function nextPage() {
    if (!pdfDoc || currentPage >= totalPages) return currentPage;
    currentPage += 1;
    return currentPage;
  }

  function prevPage() {
    if (!pdfDoc || currentPage <= 1) return currentPage;
    currentPage -= 1;
    return currentPage;
  }

  function zoomIn() {
    zoomScale = Math.min(3.0, Number((zoomScale + 0.15).toFixed(2)));
    return zoomScale;
  }

  function zoomOut() {
    zoomScale = Math.max(0.5, Number((zoomScale - 0.15).toFixed(2)));
    return zoomScale;
  }

  function resetFitWidth() {
    fitWidthMode = true;
    zoomScale = 1.0;
  }

  function getState() {
    return {
      hasDoc: Boolean(pdfDoc),
      currentPage,
      totalPages,
      zoomScale,
      fitWidthMode
    };
  }

  return {
    loadDocument,
    renderPage,
    nextPage,
    prevPage,
    zoomIn,
    zoomOut,
    resetFitWidth,
    getState
  };
})();
