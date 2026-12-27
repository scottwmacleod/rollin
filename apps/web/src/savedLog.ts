import type { Entry } from "./Result";
import { addEntry, cleanLog, keepSame, loadLog, mergeLoaded, ROLL_LOG_KEY } from "./rollLog.ts";
import type { Storage } from "./storage";
import { afterPaint, orElse, quietly, readTwice } from "./storage/safely";

interface Page {
  storage: () => Storage | null;
  entries: () => Entry[];
  show: (entries: Entry[]) => void;
  readAtLast: () => void;
  lost: () => void;
}

export interface SavedLog {
  isRead: () => boolean;
  read: (storage: Storage) => Promise<Entry[]>;
  withSaved: (saved: Entry[]) => Entry[];
  listen: (storage: Storage) => () => void;
  add: (input: string, report: Entry["report"], values?: Entry["values"]) => void;
  clear: () => void;
  restore: (entries: Entry[]) => void;
  save: () => void;
  finishSaving: () => Promise<void>;
  replaced: () => void;
}

export function createSavedLog(page: Page): SavedLog {
  let hasBeenRead = false;
  let saving = Promise.resolve();
  const isRead = () => hasBeenRead;

  const withSaved = (saved: Entry[]) => mergeLoaded(saved, page.entries());

  function addSaved(saved: Entry[]): void {
    hasBeenRead = true;
    page.show(withSaved(saved));
    page.readAtLast();
  }

  async function write(storage: Storage): Promise<void> {
    if (!isRead()) {
      const saved = await orElse(loadLog(storage), null);
      if (saved === null || isRead()) return;
      addSaved(saved);
    }
    await storage.set(ROLL_LOG_KEY, page.entries());
  }

  function save(): void {
    const storage = page.storage();
    if (storage) saving = quietly(write(storage), page.lost);
  }

  const late = afterPaint(save);

  function arrived(value: unknown): void {
    if (isRead()) {
      late.now();
      page.show(keepSame(page.entries(), cleanLog(value)));
      return;
    }
    const hasRolled = page.entries().length > 0;
    addSaved(cleanLog(value));
    if (hasRolled) save();
  }

  return {
    isRead,
    read: async (storage) => {
      const saved = await readTwice(async () => loadLog(storage), null);
      hasBeenRead = saved !== null;
      return saved ?? [];
    },
    withSaved,
    listen: (storage) => storage.subscribe<unknown>(ROLL_LOG_KEY, arrived),
    add: (input, report, values) => {
      page.show(addEntry(page.entries(), { input, report, ...(values && { values }) }));
      if (page.storage()) late.soon();
    },
    clear: () => {
      late.drop();
      page.show([]);
      const storage = page.storage();
      if (storage && isRead()) void quietly(storage.delete(ROLL_LOG_KEY), page.lost);
    },
    restore: (entries) => {
      page.show(withSaved(entries));
      save();
    },
    save,
    finishSaving: async () => {
      late.now();
      await saving;
    },
    replaced: () => {
      hasBeenRead = true;
    },
  };
}
