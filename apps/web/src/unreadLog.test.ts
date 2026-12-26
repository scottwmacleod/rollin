import { roll } from "@rollin/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildBackup } from "./backup";
import { ROLL_LOG_KEY } from "./rollLog.ts";
import { createSavedData } from "./savedData";
import type { SavedData } from "./savedData";
import type { Storage } from "./storage";
import type { FakeStorage } from "./storage/fake";
import { fakeStorage, opened, settle } from "./storage/fake";

const report = roll("3", () => 1);
const entry = (id: number, input: string) => ({ id, input, report });
const log = [entry(1, "d4"), entry(2, "d6")];

const inputs = (saved: SavedData) => saved.state().entries.map((e) => [e.id, e.input]);

async function startedUnread(
  failedReads: number,
): Promise<{ fake: FakeStorage; saved: SavedData }> {
  const fake = await fakeStorage({ [ROLL_LOG_KEY]: log });
  fake.failReads(ROLL_LOG_KEY, failedReads);
  const saved = createSavedData();
  saved.start(opened(fake.storage));
  await settle();
  await settle();
  return { fake, saved };
}

describe("a saved roll log that can't be read", () => {
  it("is read again when one read fails", async () => {
    expect.assertions(1);
    const { saved } = await startedUnread(1);
    expect(saved.state()).toMatchObject({ entries: log, kept: true });
  });

  it("is never replaced while it can't be read, and says rolls aren't kept", async () => {
    expect.assertions(4);
    const { fake, saved } = await startedUnread(9);
    expect(saved.state()).toMatchObject({ entries: [], kept: false });
    saved.addRoll("d8", report);
    await settle();
    const shown = saved.state().entries;
    saved.clearLog();
    await settle();
    saved.restoreLog(shown);
    await settle();
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual(log);
    expect(inputs(saved)).toStrictEqual([[1, "d8"]]);
    expect(saved.state().kept).toBe(false);
  });

  it("comes back with the next roll once it can be read, with nothing doubled", async () => {
    expect.assertions(3);
    const { fake, saved } = await startedUnread(3);
    saved.addRoll("d8", report);
    await settle();
    saved.addRoll("d10", report);
    saved.addRoll("d12", report);
    await settle();
    expect(inputs(saved)).toStrictEqual([
      [1, "d4"],
      [2, "d6"],
      [3, "d8"],
      [4, "d10"],
      [5, "d12"],
    ]);
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual(saved.state().entries);
    expect(saved.state().kept).toBe(true);
  });

  it("still warns after it comes back if something else wasn't saved", async () => {
    expect.assertions(2);
    const { fake, saved } = await startedUnread(2);
    fake.failing.add("settings");
    saved.changeSettings({ keypad: "on" });
    saved.addRoll("d8", report);
    await settle();
    expect(saved.state().entries).toHaveLength(3);
    expect(saved.state().kept).toBe(false);
  });

  it("takes the log another tab sends, and adds the rolls made here", async () => {
    expect.assertions(2);
    const { fake, saved } = await startedUnread(3);
    saved.addRoll("d8", report);
    await settle();
    await fake.otherTab(ROLL_LOG_KEY, [...log, entry(3, "d20")]);
    await settle();
    expect(inputs(saved)).toStrictEqual([
      [1, "d4"],
      [2, "d6"],
      [3, "d20"],
      [4, "d8"],
    ]);
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual(saved.state().entries);
  });

  it("is replaced by the log in an imported backup, but not by a backup without one", async () => {
    expect.assertions(4);
    const { fake, saved } = await startedUnread(9);
    const source = await fakeStorage({ [ROLL_LOG_KEY]: [entry(1, "d100")] });
    await saved.importBackup(await buildBackup(source.storage, { rollLog: false }));
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual(log);
    expect(saved.state().kept).toBe(false);
    saved.addRoll("d8", report);
    await saved.importBackup(await buildBackup(source.storage, { rollLog: true }));
    await settle();
    expect(inputs(saved)).toStrictEqual([[1, "d100"]]);
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual([entry(1, "d100")]);
  });
});

describe("storage that doesn't answer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is mentioned after 3 seconds, and a late answer brings everything back once", async () => {
    expect.assertions(5);
    const fake = await fakeStorage({ [ROLL_LOG_KEY]: log });
    const opening = Promise.withResolvers<{ storage: Storage; kept: boolean }>();
    const saved = createSavedData();
    saved.start(async () => opening.promise);
    saved.addRoll("d8", report);
    vi.advanceTimersByTime(2999);
    expect(saved.state().kept).toBe(true);
    vi.advanceTimersByTime(1);
    expect(saved.state().kept).toBe(false);
    opening.resolve({ storage: fake.storage, kept: true });
    vi.useRealTimers();
    await settle();
    expect(saved.state().kept).toBe(true);
    expect(inputs(saved)).toStrictEqual([
      [1, "d4"],
      [2, "d6"],
      [3, "d8"],
    ]);
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual(saved.state().entries);
  });
});
