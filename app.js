const $ = s => document.querySelector(s);
const cache = {}, path = [];
let folders = [], history_ = [], current = null;

const say = t => { $('#status').textContent = t; $('#status').hidden = !t; };
const guard = fn => async (...a) => {
  try { await fn(...a); } catch (e) { console.error(e); say('Ralat: ' + e.message); }
};

function tick() {
  const n = new Date();
  $('#clock').textContent = n.toLocaleTimeString('ms-MY', {hour: '2-digit', minute: '2-digit', hour12: false});
  $('#date').textContent = n.toLocaleDateString('ms-MY', {weekday: 'long', day: 'numeric', month: 'long'});
}

const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }
};

async function api(aksi, id) {
  const pass = store.get('pass') || prompt('Kata laluan my_Pdf:');
  if (!pass) throw new Error('Kata laluan diperlukan. Tekan Muat semula.');
  const res = await fetch(CONFIG.URL_APPS_SCRIPT, {method: 'POST', body: JSON.stringify({aksi, id, pass})});
  const out = await res.json().catch(() => { throw new Error('Apps Script tidak memulangkan data. Semak deployment.'); });
  if (!out.ok) {
    if (out.ralat === 'PASS') { store.set('pass', ''); throw new Error('Kata laluan salah. Tekan Muat semula.'); }
    throw new Error(out.ralat);
  }
  store.set('pass', pass);
  return out;
}

const load = guard(async fresh => {
  const id = path.at(-1) || '';
  $('#up').hidden = !path.length;
  if (fresh || !cache[id]) {
    say('Memuatkan folder…');
    folders = []; draw();
    cache[id] = (await api('senarai', id)).items;
  }
  if (id !== (path.at(-1) || '')) return;
  folders = cache[id];
  say(''); draw();
});

async function record(f) {
  let r = await DB.get(f.id);
  if (r) return r;
  say('Memuat turun ' + f.name + '…');
  const {data} = await api('fail', f.id);
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  r = {id: f.id, name: f.name, blob: new Blob([bytes], {type: 'application/pdf'}), ink: {}, opened: Date.now()};
  await DB.put(r);
  say('');
  return r;
}

async function refresh() {
  history_ = (await DB.all()).sort((a, b) => b.opened - a.opened);
  draw();
}

function setPen(on) {
  $('[data-act=pen]').setAttribute('aria-pressed', on);
  Viewer.pen(on);
}

const openFile = guard(async (f, pen) => {
  current = await record(f);
  current.opened = Date.now();
  await DB.put(current);
  $('#title').textContent = current.name;
  $('#home').hidden = true;
  $('#reader').hidden = false;
  scrollTo(0, 0);
  say('');
  setPen(!!pen);
  await Viewer.show(current);
});

const download = guard(async f => {
  const r = await record(f);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(r.blob);
  a.download = r.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  await refresh();
});

const remove = guard(async f => {
  if (!confirm('Buang salinan luar talian dan catatan "' + f.name + '"? Fail di Drive tidak dipadam.')) return;
  await DB.del(f.id);
  await refresh();
});

const icon = (i, label, act) =>
  `<button class="btn icon${act === 'del' ? ' danger' : ''}" data-act="${act}" aria-label="${label}"><svg><use href="#i-${i}"/></svg></button>`;

function render(sel, items) {
  $(sel).replaceChildren(...items.map(f => {
    const li = document.createElement('li');
    li.className = f.folder ? 'folder' : 'file';
    li.innerHTML = '<button class="open"></button>' +
      (f.folder ? '' : icon('down', 'Muat turun', 'down') + icon('pen', 'Pensel', 'pen') + icon('del', 'Buang', 'del'));
    li.querySelector('.open').textContent = f.name;
    li.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'down') download(f);
      else if (act === 'del') remove(f);
      else if (f.folder) { path.push(f.id); load(); }
      else openFile(f, act === 'pen');
    };
    return li;
  }));
  if (!items.length) $(sel).innerHTML = '<li class="empty">Tiada fail.</li>';
}

function draw() {
  render('#folders', folders);
  render('#history', history_);
}

tick(); setInterval(tick, 1000);
document.documentElement.dataset.theme = store.get('theme') || '';
$('#theme').onclick = () => {
  const r = document.documentElement;
  const dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  r.dataset.theme = dark ? 'light' : 'dark';
  store.set('theme', r.dataset.theme);
};
$('#up').onclick = () => { path.pop(); load(); };
$('#reload').onclick = () => load(true);
$('#clear').onclick = guard(async () => {
  if (!confirm('Kosongkan sejarah, salinan luar talian dan semua catatan?')) return;
  await DB.clear(); await refresh();
});
$('#back').onclick = guard(async () => {
  Viewer.stop(); say('');
  $('#reader').hidden = true; $('#home').hidden = false;
  await refresh();
});
$('.bar').onclick = guard(async e => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'pen') setPen(e.target.closest('button').getAttribute('aria-pressed') !== 'true');
  if (act === 'down') await download(current);
  if (act === 'del' && confirm('Buang semua catatan pada fail ini?')) await Viewer.clear();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
guard(refresh)();
load();
