import { STORAGE } from '../shared/release.ts';
import { emptyDb, type Db } from './handler.ts';

const DB_NAME = STORAGE;
const STORE = 'state';
const KEY = 'db';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const loadDb = async (): Promise<Db> =>
  (await run<Db | undefined>('readonly', (store) => store.get(KEY))) ?? emptyDb();

export const saveDb = async (db: Db): Promise<void> => {
  await run('readwrite', (store) => store.put(db, KEY));
};
