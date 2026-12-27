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
  if (!isRecord(report) || (value.values !== undefined && !isRecord(value.values))) return false;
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

function valuesUsed(report: Entry["report"], values: Entry["values"] = {}): Entry["values"] {
  if (!("ok" in report)) return undefined;
  const written = report.ok.rolls.map((roll) => roll.formula.toLowerCase()).join(" ");
  const names = new Set(Array.from(written.matchAll(/@(?<name>\w+)/gu), ([, name = ""]) => name));
  const used = Object.entries(values).filter(([name]) => names.has(name));
  return used.length > 0 ? Object.fromEntries(used) : undefined;
}

export function addEntry(entries: Entry[], { input, report, values }: Omit<Entry, "id">): Entry[] {
  const used = valuesUsed(report, values);
  const id = nextEntryId(entries);
  return capLog([...entries, { id, input, report, ...(used && { values: used }) }]);
}

export function mergeLoaded(saved: Entry[], early: Entry[]): Entry[] {
  const first = nextEntryId(saved);
  return capLog([...saved, ...early.map((e, i) => ({ ...e, id: first + i }))]);
}

export async function loadLog(storage: Storage): Promise<Entry[]> {
  return cleanLog(await storage.get<unknown>(ROLL_LOG_KEY));
}
