import type { Storage } from "./types";

const STORE = "kv";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

async function connect(name: string): Promise<IDBDatabase> {
  const open = indexedDB.open(name, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  return request(open);
}

async function connectAgain(name: string): Promise<IDBDatabase> {
  const open = indexedDB.open(name, 1);
  open.onupgradeneeded = () => open.transaction?.abort();
  return request(open);
}

export async function openIndexedDbStorage(name = "rollin"): Promise<Storage> {
  let db = await connect(name);
  let reconnecting: Promise<IDBDatabase> | null = null;

  async function reconnect(): Promise<void> {
    reconnecting ??= connectAgain(name);
    try {
      db = await reconnecting;
    } finally {
      reconnecting = null;
    }
  }

  async function transaction<T>(
    mode: IDBTransactionMode,
    run: (tx: IDBTransaction) => Promise<T>,
  ): Promise<T> {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(STORE, mode);
    } catch {
      await reconnect();
      tx = db.transaction(STORE, mode);
    }
    return run(tx);
  }

  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(name);

  const write = async (apply: (store: IDBObjectStore) => void) => {
    await transaction("readwrite", async (tx) => {
      apply(tx.objectStore(STORE));
      tx.commit();
      await done(tx);
    });
  };

  const announce = (key: string, value: unknown) => {
    channel?.postMessage({ key, value });
  };

  return {
    async get<T>(key: string) {
      const value: unknown = await transaction("readonly", async (tx) =>
        request<unknown>(tx.objectStore(STORE).get(key)),
      );
      return value as T | undefined;
    },
    async set(key, value) {
      await write((store) => store.put(value, key));
      announce(key, value);
    },
    async setAll(values) {
      const entries = Object.entries(values);
      await write((store) => {
        for (const [key, value] of entries) store.put(value, key);
      });
      for (const [key, value] of entries) announce(key, value);
    },
    async delete(key) {
      await write((store) => store.delete(key));
      channel?.postMessage({ key, value: undefined });
    },
    subscribe<T>(key: string, listener: (value: T | undefined) => void) {
      if (!channel) return () => {};
      const onMessage = (event: MessageEvent<{ key: string; value: T | undefined }>) => {
        if (event.data.key === key) listener(event.data.value);
      };
      channel.addEventListener("message", onMessage);
      return () => channel.removeEventListener("message", onMessage);
    },
  };
}
