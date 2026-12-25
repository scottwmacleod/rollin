import type { Storage } from "./types";

export function memoryStorage(): Storage {
  const data = new Map<string, unknown>();
  const set = async (key: string, value: unknown) => void data.set(key, value);
  return {
    get: async <T>(key: string) => data.get(key) as T | undefined,
    set,
    setAll: async (values) => {
      await Promise.all(
        Object.entries(values).map(async ([key, value]) => {
          await set(key, value);
        }),
      );
    },
    delete: async (key) => void data.delete(key),
    subscribe: () => () => {},
  };
}
