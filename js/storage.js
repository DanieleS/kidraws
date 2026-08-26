/**
 * storage.js — salvataggio dei disegni in corso (IndexedDB).
 *
 * localStorage non basta: un PNG anche piccolo ci sta stretto e Safari e'
 * severo sulla quota. IndexedDB tiene Blob nativi senza base64.
 */

const DB_NAME = 'pastellandia';
const STORE = 'disegni';
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(mode, fn) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    // Se IndexedDB non e' disponibile (private browsing) l'app deve
    // continuare a funzionare: si perde solo il salvataggio automatico.
    console.warn('storage non disponibile', err);
    return null;
  }
}

export function saveDrawing(pageId, blob, stickers) {
  return tx('readwrite', (s) => s.put({ blob, stickers, at: Date.now() }, pageId));
}

export function loadDrawing(pageId) {
  return tx('readonly', (s) => s.get(pageId));
}

export function deleteDrawing(pageId) {
  return tx('readwrite', (s) => s.delete(pageId));
}
