const PDF = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const FILES = ['./', './index.html', './styles.css', './config.js', './db.js', './viewer.js', './app.js',
  './manifest.json', PDF + 'pdf.min.js', PDF + 'pdf.worker.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open('mypdf-1').then(c => c.addAll(FILES))));
self.addEventListener('fetch', e => {
  const u = e.request.url;
  if (e.request.method !== 'GET' || !(u.startsWith(self.registration.scope) || u.startsWith(PDF))) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open('mypdf-1').then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
