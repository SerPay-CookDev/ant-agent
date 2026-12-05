// Минималистичный IndexedDB-обёртка: ноль зависимостей, local-first хранилище.
const DB_NAME = "anthill";
const DB_VERSION = 1;
export const STORES = ["agents", "sessions", "messages", "memory", "connectors", "kv"] as const;
export type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB недоступна"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          const store = db.createObjectStore(s, { keyPath: "id" });
          if (s === "messages") store.createIndex("sessionId", "sessionId", { unique: false });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function idbAll<T>(store: StoreName): Promise<T[]> {
  try {
    return (await tx<T[]>(store, "readonly", (s) => s.getAll())) ?? [];
  } catch {
    return [];
  }
}

export async function idbPut(store: StoreName, value: { id: string } & Record<string, unknown>): Promise<void> {
  await tx(store, "readwrite", (s) => s.put(value));
}

export async function idbDelete(store: StoreName, id: string): Promise<void> {
  await tx(store, "readwrite", (s) => s.delete(id));
}

export async function idbBySession(sessionId: string): Promise<import("./types").ChatMessage[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const t = db.transaction("messages", "readonly");
      const idx = t.objectStore("messages").index("sessionId");
      const req = idx.getAll(sessionId);
      req.onsuccess = () => resolve((req.result as import("./types").ChatMessage[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const rows = await idbAll<{ id: string; value: T }>("kv");
  return rows.find((r) => r.id === key)?.value;
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  await idbPut("kv", { id: key, value });
}
