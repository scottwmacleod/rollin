import { isRecord } from "./characters";
import type { Entry } from "./Result";
import type { Storage } from "./storage";

export const ROLL_LOG_KEY = "rollLog";
export const MAX_ENTRIES = 500;

export function isEntry(value: unknown): value is Entry {
  if (!isRecord(value) || typeof value.id !== "number" || typeof value.input !== "string") {
    return false;
  }
  const report = value.report;
  if (!isRecord(report)) return false;
  if ("ok" in report) return isRecord(report.ok) && Array.isArray(report.ok.rolls);
  return isRecord(report.error) && typeof report.error.message === "string";
}

function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => sameData(v, b[i]));
  }
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && sameData(a[key], b[key]))
  );
}

function keepKnown(entries: Entry[], known: Entry[]): Entry[] {
  const byId = new Map(known.map((entry) => [entry.id, entry]));
  return entries.map((entry) => {
    const old = byId.get(entry.id);
    return old !== undefined && sameData(old, entry) ? old : entry;
  });
}

export function cleanLog(value: unknown, known: Entry[] = []): Entry[] {
  return Array.isArray(value) ? keepKnown(capLog(value.filter(isEntry)), known) : [];
}

export function capLog(entries: Entry[]): Entry[] {
  return entries.length > MAX_ENTRIES ? entries.slice(entries.length - MAX_ENTRIES) : entries;
}

export function nextEntryId(entries: Entry[]): number {
  return entries.reduce((max, e) => Math.max(max, e.id), 0) + 1;
}

export function addEntry(entries: Entry[], input: string, report: Entry["report"]): Entry[] {
  return capLog([...entries, { id: nextEntryId(entries), input, report }]);
}

export function mergeLoaded(saved: Entry[], early: Entry[]): Entry[] {
  const first = nextEntryId(saved);
  return capLog([...saved, ...early.map((e, i) => ({ ...e, id: first + i }))]);
}

export async function loadLog(storage: Storage): Promise<Entry[]> {
  return cleanLog(await storage.get<unknown>(ROLL_LOG_KEY));
}
