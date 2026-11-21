/** Wrapper enxuto sobre `window.indexedDB` para fila offline (`financas_offline` / `outbox`). */

const DB_NAME = 'financas_offline';
const STORE_NAME = 'outbox';
const DB_VERSION = 1;

export interface OutboxMeta {
  kind: 'transaction' | 'card_purchase';
  tempId: number;
  cardId?: number;
  closingDay?: number;
  dueDay?: number;
}

export interface OutboxItem {
  id: string;
  createdAt: string;
  method: 'POST';
  url: string;
  body: unknown;
  label: string;
  amountCents: number;
  category: string | null;
  monthRef: string;
  meta?: OutboxMeta;
}

export type NewOutboxItem = Omit<OutboxItem, 'id' | 'createdAt'>;

let dbPromise: Promise<IDBDatabase> | null = null;
const listeners = new Set<() => void>();

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Falha ao abrir IndexedDB.'));
    };
  });

  return dbPromise;
}

function runTx<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const req = action(tx.objectStore(STORE_NAME));
        req.onsuccess = () => resolve(req.result);
        tx.onerror = () => reject(tx.error ?? req.error ?? new Error('Erro no IndexedDB.'));
      }),
  );
}

export async function enqueueOutbox(input: NewOutboxItem): Promise<OutboxItem> {
  const item: OutboxItem = { ...input, id: generateId(), createdAt: new Date().toISOString() };
  await runTx('readwrite', (store) => store.put(item));
  notify();
  return item;
}

export async function listOutbox(): Promise<OutboxItem[]> {
  const items = await runTx<OutboxItem[]>('readonly', (store) => store.getAll() as IDBRequest<OutboxItem[]>);
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeOutbox(id: string): Promise<void> {
  await runTx('readwrite', (store) => store.delete(id));
  notify();
}

export async function countOutbox(): Promise<number> {
  return runTx('readonly', (store) => store.count());
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
