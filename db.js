const DB = (() => {
  let p;
  const open = () => p ||= new Promise((ok, no) => {
    const r = indexedDB.open('my_Pdf_v2', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', {keyPath: 'id'});
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction('files', mode), r = fn(t.objectStore('files'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };
  return {
    get: id => run('readonly', s => s.get(id)),
    all: () => run('readonly', s => s.getAll()),
    put: v => run('readwrite', s => s.put(v)),
    del: id => run('readwrite', s => s.delete(id)),
    clear: () => run('readwrite', s => s.clear())
  };
})();
