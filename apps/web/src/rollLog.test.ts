import { describe, expect, it } from "vitest";

import type { Entry } from "./Result";
import {
  addEntry,
  cleanLog,
  isEntry,
  loadLog,
  MAX_ENTRIES,
  mergeLoaded,
  nextEntryId,
  ROLL_LOG_KEY,
} from "./rollLog.ts";
import { memoryStorage } from "./storage";

const entry = (id: number): Entry => ({
  id,
  input: "d6",
  report: { error: { message: "x" } } as Entry["report"],
});

describe("roll log persistence", () => {
  it("round-trips and starts empty", async () => {
    const storage = memoryStorage();
    expect(await loadLog(storage)).toEqual([]);
    await storage.set(ROLL_LOG_KEY, [entry(1), entry(2)]);
    expect((await loadLog(storage)).map((e) => e.id)).toEqual([1, 2]);
  });

  it("keeps only the newest 500", () => {
    const saved = cleanLog(Array.from({ length: 520 }, (_, i) => entry(i + 1)));
    expect(saved).toHaveLength(MAX_ENTRIES);
    expect(saved[0]?.id).toBe(21);
    expect(saved.at(-1)?.id).toBe(520);
    const added = addEntry(saved, "d6", entry(0).report);
    expect(added).toHaveLength(MAX_ENTRIES);
    expect(added.at(-1)?.id).toBe(521);
  });

  it("picks an id past the largest saved", () => {
    expect(nextEntryId([])).toBe(1);
    expect(nextEntryId([entry(4), entry(9)])).toBe(10);
  });
});

describe("roll log entry check", () => {
  const ok = { id: 2, input: "d20", report: { ok: { kind: "rolls", rolls: [] } } };

  it("accepts ok and error reports", () => {
    expect(isEntry(ok)).toBe(true);
    expect(isEntry(entry(1))).toBe(true);
  });

  it("rejects entries without a usable report, id or input", () => {
    for (const bad of [
      null,
      "d20",
      [],
      { id: 1, input: "d20" },
      { id: 1, input: "d20", report: null },
      { id: 1, input: "d20", report: {} },
      { id: 1, input: "d20", report: { ok: {} } },
      { id: 1, input: "d20", report: { error: {} } },
      { id: "1", input: "d20", report: ok.report },
      { id: 1, input: 20, report: ok.report },
    ]) {
      expect(isEntry(bad)).toBe(false);
    }
  });

  it("cleanLog keeps the valid entries and tolerates non-arrays", () => {
    expect(cleanLog([{ id: 1, input: "d20" }, ok, 7])).toEqual<unknown>([ok]);
    expect(cleanLog(undefined)).toEqual([]);
  });

  it("cleanLog keeps the entry it already has when nothing in it changed", () => {
    const known = [entry(1), entry(2)];
    const cleaned = cleanLog(structuredClone([...known, entry(3)]), known);
    expect(cleaned).toStrictEqual([...known, entry(3)]);
    expect(cleaned[0]).toBe(known[0]);
    expect(cleaned[1]).toBe(known[1]);
  });

  it("cleanLog takes the new entry when an id comes back with other dice", () => {
    const old = { id: 2, input: "d20", report: { ok: { kind: "rolls", rolls: [{ total: 4 }] } } };
    const next = { ...old, report: { ok: { kind: "rolls", rolls: [{ total: 5 }] } } };
    expect(cleanLog([next], cleanLog([old]))).toStrictEqual<unknown>([next]);
    expect(cleanLog([ok], cleanLog([old]))).toStrictEqual<unknown>([ok]);
  });

  it("loadLog drops a saved bad entry", async () => {
    const storage = memoryStorage();
    await storage.set("rollLog", [{ id: 1, input: "d20" }, ok, "junk"]);
    expect(await loadLog(storage)).toEqual<unknown>([ok]);
  });
});

describe("adding rolls to the log", () => {
  const report = entry(0).report;

  it("gives every roll in one batch its own id, none lost", () => {
    const updaters = [
      (log: Entry[]) => addEntry(log, "d20", report),
      (log: Entry[]) => addEntry(log, "d6", report),
    ];
    const log = updaters.reduce((current, update) => update(current), [entry(1)]);
    expect(log.map((e) => e.id)).toEqual([1, 2, 3]);
    expect(log.map((e) => e.input)).toEqual(["d6", "d20", "d6"]);
  });

  it("puts rolls made before the load after the saved ones", () => {
    const merged = mergeLoaded([entry(4), entry(5)], [entry(1), entry(2)]);
    expect(merged.map((e) => e.id)).toStrictEqual([4, 5, 6, 7]);
  });
});
