import type { Roster } from "../characters";
import { createSavedData } from "../savedData";
import type { SavedData } from "../savedData";
import { memoryStorage } from "./memory";
import type { Storage } from "./types";

export interface FakeStorage {
  storage: Storage;
  failing: Set<string>;
  failReads: (key: string, times: number) => void;
  peek: (key: string) => unknown;
  otherTab: (key: string, value: unknown) => Promise<void>;
}

export async function fakeStorage(initial: Record<string, unknown> = {}): Promise<FakeStorage> {
  const inner = memoryStorage();
  const saved = new Map(Object.entries(initial));
  await Promise.all(
    Object.entries(initial).map(async ([key, value]) => {
      await inner.set(key, value);
    }),
  );
  const deliveries = new Map<string, Set<() => Promise<void>>>();
  const failing = new Set<string>();
  const readsToFail = new Map<string, number>();
  const storage: Storage = {
    get: async <T>(key: string) => {
      const left = readsToFail.get(key) ?? 0;
      readsToFail.set(key, left - 1);
      if (left > 0) throw new Error("read failed");
      const value = await inner.get<T>(key);
      return value;
    },
    set: async (key, value) => {
      if (failing.has(key)) throw new Error("quota");
      await inner.set(key, value);
      saved.set(key, value);
    },
    setAll: async (values) => {
      const entries = Object.entries(values);
      if (entries.some(([key]) => failing.has(key))) throw new Error("quota");
      await inner.setAll(values);
      for (const [key, value] of entries) saved.set(key, value);
    },
    delete: async (key) => {
      if (failing.has(key)) throw new Error("quota");
      await inner.delete(key);
      saved.delete(key);
    },
    subscribe: (key, listener) => {
      const deliver = async () => {
        listener(await inner.get(key));
      };
      const forKey = deliveries.get(key) ?? new Set();
      forKey.add(deliver);
      deliveries.set(key, forKey);
      return () => {
        forKey.delete(deliver);
      };
    },
  };
  return {
    storage,
    failing,
    failReads: (key: string, times: number) => {
      readsToFail.set(key, times);
    },
    peek: (key: string) => saved.get(key),
    otherTab: async (key: string, value: unknown) => {
      await inner.set(key, value);
      saved.set(key, value);
      await Promise.all(
        [...(deliveries.get(key) ?? [])].map(async (deliver) => {
          await deliver();
        }),
      );
    },
  };
}

export async function settle(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

export function opened(
  storage: Storage,
  kept = true,
): () => Promise<{ storage: Storage; kept: boolean }> {
  return async () => {
    await settle();
    return { storage, kept };
  };
}

export async function startedWith(
  initial: Record<string, unknown> = {},
  now?: () => number,
  firstVisit?: Roster,
): Promise<{ fake: FakeStorage; saved: SavedData }> {
  const fake = await fakeStorage(initial);
  const saved = createSavedData(now, firstVisit);
  saved.start(opened(fake.storage));
  await settle();
  await settle();
  return { fake, saved };
}
