const Viewer = (() => {
  let job = 0, pen = false, rec = null;
  const box = () => document.querySelector('#pages');

  async function show(record) {
    const mine = ++job;
    rec = record; rec.ink ||= {};
    box().replaceChildren();
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf = await pdfjsLib.getDocument({data: await rec.blob.arrayBuffer()}).promise;
    for (let n = 1; n <= pdf.numPages && mine === job; n++) {
      const page = await pdf.getPage(n);
      const w = box().clientWidth - 24;
      const scale = w / page.getViewport({scale: 1}).width * Math.min(devicePixelRatio, 2);
      const view = page.getViewport({scale});
      const wrap = document.createElement('div');
      const base = document.createElement('canvas'), ink = document.createElement('canvas');
      wrap.className = 'sheet';
      base.width = ink.width = view.width;
      base.height = ink.height = view.height;
      ink.className = 'ink';
      await page.render({canvasContext: base.getContext('2d'), viewport: view}).promise;
      if (mine !== job) return;
      wrap.append(base, ink);
      box().append(wrap);
      draw(ink, n);
    }
  }

  function draw(c, n) {
    const x = c.getContext('2d');
    const line = (a, b) => {
      x.strokeStyle = '#d0021b'; x.lineCap = 'round'; x.lineWidth = c.width / 300;
      x.beginPath(); x.moveTo(a[0] * c.width, a[1] * c.height);
      x.lineTo(b[0] * c.width, b[1] * c.height); x.stroke();
    };
    (rec.ink[n] || []).forEach(s => s.forEach((pt, i) => line(s[i - 1] || pt, pt)));
    let s = null;
    const at = e => {
      const r = c.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    };
    c.onpointerdown = e => {
      if (!pen || !e.isPrimary) return;
      c.setPointerCapture(e.pointerId);
      s = [at(e)];
      (rec.ink[n] ||= []).push(s);
      line(s[0], s[0]);
    };
    c.onpointermove = e => {
      if (!s || !e.isPrimary) return;
      const pt = at(e);
      line(s[s.length - 1], pt); s.push(pt);
    };
    c.onpointerup = c.onpointercancel = () => {
      if (s) DB.put(rec);
      s = null;
    };
  }

  return {
    show,
    stop() { job++; box().replaceChildren(); },
    pen(on) { pen = on; box().classList.toggle('drawing', on); },
    async clear() {
      rec.ink = {};
      await DB.put(rec);
      box().querySelectorAll('.ink').forEach(c => c.getContext('2d').clearRect(0, 0, c.width, c.height));
    }
  };
})();
