/**
 * storage.ts — salvataggio dei disegni in corso (IndexedDB).
 *
 * localStorage non basta: un PNG anche piccolo ci sta stretto e Safari e'
 * severo sulla quota. IndexedDB tiene Blob nativi senza base64.
 */

import type { Sticker } from './stickers.js';

const DB_NAME = 'pastellandia';
const STORE = 'disegni';

/** Quello che finisce nel database per ogni disegno. */
export interface SavedDrawing {
  /** il livello `paint` in PNG */
  blob: Blob;
  stickers: Sticker[];
  /** quando e' stato salvato (Date.now()) */
  at: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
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

async function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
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

export function saveDrawing(
  pageId: string,
  blob: Blob,
  stickers: Sticker[],
): Promise<IDBValidKey | null> {
  const record: SavedDrawing = { blob, stickers, at: Date.now() };
  return tx('readwrite', (s) => s.put(record, pageId));
}

export async function loadDrawing(pageId: string): Promise<SavedDrawing | null> {
  const saved = await tx<SavedDrawing | undefined>('readonly', (s) => s.get(pageId));
  return saved ?? null;
}

export function deleteDrawing(pageId: string): Promise<undefined | null> {
  return tx('readwrite', (s) => s.delete(pageId));
}
