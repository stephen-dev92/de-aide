// The draft's cover picture lives in IndexedDB. The shrunk picture can be over a megabyte, and
// localStorage is small (about 5 MB for the whole site). Every call resolves quietly when
// IndexedDB is unavailable, so a missing picture never breaks the wizard.

const DB = 'de-aide';
const STORE = 'drafts';
const KEY = 'draft-cover';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Runs one request in its own transaction and resolves with the request's result. */
function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = action(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

export function loadCover(): Promise<string | undefined> {
  return run<unknown>('readonly', (s) => s.get(KEY))
    .then((v) => (typeof v === 'string' ? v : undefined))
    .catch(() => undefined);
}

/** Resolves to false if the browser refuses the write. */
export function saveCover(dataUrl: string): Promise<boolean> {
  return run('readwrite', (s) => s.put(dataUrl, KEY))
    .then(() => true)
    .catch(() => false);
}

export function clearCover(): Promise<void> {
  return run('readwrite', (s) => s.delete(KEY))
    .then(() => undefined)
    .catch(() => undefined);
}
