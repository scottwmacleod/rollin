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

export function cleanLog(value: unknown): Entry[] {
  return Array.isArray(value) ? capLog(value.filter(isEntry)) : [];
}

export function capLog(entries: Entry[]): Entry[] {
  return entries.length > MAX_ENTRIES ? entries.slice(entries.length - MAX_ENTRIES) : entries;
}

export function keepSame(shown: Entry[], arrived: Entry[]): Entry[] {
  const byId = new Map(shown.map((entry) => [entry.id, entry]));
  return arrived.map((entry) => {
    const old = byId.get(entry.id);
    return old && JSON.stringify(old) === JSON.stringify(entry) ? old : entry;
  });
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
