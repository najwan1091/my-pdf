const MyPdfDB = (() => {
  const DB_NAME = 'my_Pdf_db';
  const DB_VERSION = 1;
  const STORE_FILES = 'pdf_files';
  const STORE_RECENTS = 'recents';

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('Browser tidak menyokong IndexedDB.'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_FILES)) {
          db.createObjectStore(STORE_FILES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_RECENTS)) {
          db.createObjectStore(STORE_RECENTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB.'));
    });
  }

  async function savePdfFile(id, name, arrayBuffer) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).put({
        id,
        name,
        data: arrayBuffer,
        savedAt: Date.now()
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan PDF ke storan tempatan.'));
    });
  }

  async function getPdfFile(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readonly');
      const req = tx.objectStore(STORE_FILES).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Gagal membaca PDF dari storan tempatan.'));
    });
  }

  async function deletePdfFile(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FILES, 'readwrite');
      tx.objectStore(STORE_FILES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal memadam PDF tempatan.'));
    });
  }

  async function upsertRecent(item) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_RECENTS, 'readwrite');
      tx.objectStore(STORE_RECENTS).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal mengemas kini fail terkini.'));
    });
  }

  async function getAllRecents() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_RECENTS, 'readonly');
      const req = tx.objectStore(STORE_RECENTS).getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        list.sort((a, b) => (b.lastOpened || 0) - (a.lastOpened || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error || new Error('Gagal memuatkan fail terkini.'));
    });
  }

  async function removeRecent(id) {
    const db = await openDB();
    await deletePdfFile(id).catch(() => {});
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_RECENTS, 'readwrite');
      tx.objectStore(STORE_RECENTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal membuang fail terkini.'));
    });
  }

  async function clearAllRecents() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_RECENTS, STORE_FILES], 'readwrite');
      tx.objectStore(STORE_RECENTS).clear();
      tx.objectStore(STORE_FILES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal mengosongkan senarai terkini.'));
    });
  }

  return {
    savePdfFile,
    getPdfFile,
    upsertRecent,
    getAllRecents,
    removeRecent,
    clearAllRecents
  };
})();
