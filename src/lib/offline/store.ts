import type { QueuedSet } from "./outbox";

/**
 * Keeps the outbox on the phone (IndexedDB) so queued sets survive the app being closed.
 * Health data, so it's cleared on sign-out. Falls back to memory where IndexedDB is unavailable.
 */
const DB = "fitplan";
const STORE = "outbox";
const KEY = "sets";
let memory: QueuedSet[] = [];

const available = () => typeof indexedDB !== "undefined";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export async function loadQueue(): Promise<QueuedSet[]> {
  if (!available()) return memory;
  try {
    const v = await tx<unknown>("readonly", (s) => s.get(KEY));
    return Array.isArray(v) ? (v as QueuedSet[]) : [];
  } catch {
    return memory;
  }
}

export async function saveQueue(queue: QueuedSet[]): Promise<void> {
  memory = queue;
  if (!available()) return;
  try {
    await tx("readwrite", (s) => s.put(queue, KEY));
  } catch {
    // Storage full or blocked: the in-memory copy still uploads while the page stays open.
  }
}

export async function clearQueue(): Promise<void> {
  await saveQueue([]);
}
