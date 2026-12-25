import { roll } from "@rollin/engine";
import { afterEach, describe, expect, it } from "vitest";

import type { Choices } from "./backup";
import { BACKUP_STATE_KEY, buildBackup, fingerprint } from "./backup";
import type { Roster } from "./characters";
import { CHARACTERS_KEY, DEFAULT_ROSTER, setVariable } from "./characters";
import { PRESETS_KEY } from "./presets";
import { ROLL_LOG_KEY } from "./rollLog.ts";
import type { SavedData } from "./savedData";
import { createSavedData } from "./savedData";
import { DEFAULT_SETTINGS, SETTINGS_KEY } from "./settings";
import type { Storage } from "./storage";
import { memoryStorage } from "./storage";
import { failureOf, fakeStorage, opened, settle } from "./storage/fake";

const NOW = 1000;

const aria: Roster = {
  active: "aria",
  characters: [{ name: "aria", vars: { str: 3 }, presets: {} }],
};

const none: Choices = { characters: {}, presets: {} };

const report = roll("3", () => 1);

const entry = (id: number, input = "3") => ({ id, input, report });

const running: (() => void)[] = [];

function run(saved: SavedData, open: Parameters<SavedData["start"]>[0]) {
  const stop = saved.start(open);
  running.push(stop);
  return stop;
}

async function started(storage: Storage, kept = true) {
  const saved = createSavedData(() => NOW);
  run(saved, opened(storage, kept));
  await settle();
  await settle();
  return saved;
}

describe("saved data", () => {
  afterEach(() => {
    for (const stop of running.splice(0)) stop();
  });

  it("starts with nothing loaded, then shows what was saved", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({
      [CHARACTERS_KEY]: aria,
      [PRESETS_KEY]: { hit: "d20" },
      [SETTINGS_KEY]: { keypad: "on" },
      [ROLL_LOG_KEY]: [entry(1)],
    });
    const saved = createSavedData(() => NOW);
    expect(saved.state()).toMatchObject({ roster: null, presets: null, entries: [], kept: true });
    run(saved, opened(fake.storage));
    await settle();
    await settle();
    expect(saved.state()).toMatchObject({
      roster: aria,
      presets: { hit: "d20" },
      settings: { keypad: "on" },
      entries: [entry(1)],
      kept: true,
    });
    expect(saved.storage()).toBe(fake.storage);
  });

  it("tells listeners when the state changes, with a new state object each time", () => {
    const saved = createSavedData();
    const before = saved.state();
    let calls = 0;
    const stop = saved.subscribe(() => {
      calls += 1;
    });
    saved.addRoll("3", report);
    expect(calls).toBe(1);
    expect(saved.state()).not.toBe(before);
    expect(saved.state()).toBe(saved.state());
    stop();
    saved.addRoll("3", report);
    expect(calls).toBe(1);
  });

  it("puts rolls made before storage opens after the saved ones, and saves them", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [ROLL_LOG_KEY]: [entry(1, "d6")] });
    const saved = createSavedData();
    saved.addRoll("d8", report);
    run(saved, opened(fake.storage));
    await settle();
    await settle();
    expect(saved.state().entries.map((e) => [e.id, e.input])).toStrictEqual([
      [1, "d6"],
      [2, "d8"],
    ]);
    expect(fake.peek(ROLL_LOG_KEY)).toStrictEqual(saved.state().entries);
  });

  it("saves each roll, and clearing the log deletes it", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage();
    const saved = await started(fake.storage);
    saved.addRoll("3", report);
    saved.addRoll("3", report);
    await settle();
    expect(fake.peek(ROLL_LOG_KEY)).toHaveLength(2);
    saved.clearLog();
    await settle();
    expect(saved.state().entries).toStrictEqual([]);
    expect(fake.peek(ROLL_LOG_KEY)).toBeUndefined();
  });

  it("keeps and saves presets and settings changed before storage opens", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({
      [PRESETS_KEY]: { hit: "d20", dmg: "d8" },
      [SETTINGS_KEY]: { keypad: "off" },
    });
    const opening = Promise.withResolvers<{ storage: Storage; kept: boolean }>();
    const saved = createSavedData();
    run(saved, async () => {
      const result = await opening.promise;
      return result;
    });
    await saved.changePresetData((d) => ({
      ...d,
      globalPresets: { ...d.globalPresets, hit: "d20+5" },
    }));
    saved.changeSettings({ keypad: "on" });
    opening.resolve({ storage: fake.storage, kept: true });
    await settle();
    await settle();
    expect(saved.state().presets).toStrictEqual({ hit: "d20+5", dmg: "d8" });
    expect(saved.state().settings).toStrictEqual({ keypad: "on" });
    expect(fake.peek(SETTINGS_KEY)).toStrictEqual({ keypad: "on" });
  });

  it("saves changes to the roster, presets and settings", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [CHARACTERS_KEY]: aria });
    const saved = await started(fake.storage);
    await saved.changeRoster((r) => setVariable(r, "aria", "dex", 2, null));
    await saved.changePresetData((d) => ({ ...d, globalPresets: { hit: "d20" } }));
    saved.changeSettings({ keypad: "off" });
    await settle();
    expect(saved.state().roster?.characters[0]?.vars).toStrictEqual({ str: 3, dex: 2 });
    expect(fake.peek(CHARACTERS_KEY)).toStrictEqual(saved.state().roster);
    expect(fake.peek(PRESETS_KEY)).toStrictEqual({ hit: "d20" });
    expect(fake.peek(SETTINGS_KEY)).toStrictEqual({ keypad: "off" });
  });

  it("still shows a change that failed to save, and says storage isn't keeping it", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [CHARACTERS_KEY]: aria });
    const saved = await started(fake.storage);
    fake.failing.add(CHARACTERS_KEY);
    await saved.changeRoster((r) => setVariable(r, "aria", "dex", 2, null));
    expect(saved.state().roster?.characters[0]?.vars).toStrictEqual({ str: 3, dex: 2 });
    expect(saved.state().kept).toBe(false);
  });

  it("shows changes made in another tab until it is stopped", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage();
    const saved = createSavedData();
    const stop = run(saved, opened(fake.storage));
    await settle();
    await settle();
    await fake.otherTab(PRESETS_KEY, { hit: "d20" });
    await fake.otherTab(SETTINGS_KEY, { keypad: "on" });
    await fake.otherTab(CHARACTERS_KEY, aria);
    await fake.otherTab(ROLL_LOG_KEY, [entry(3)]);
    expect(saved.state()).toMatchObject({
      presets: { hit: "d20" },
      settings: { keypad: "on" },
      roster: aria,
      entries: [entry(3)],
    });
    stop();
    await fake.otherTab(PRESETS_KEY, { other: "d4" });
    expect(saved.state().presets).toStrictEqual({ hit: "d20" });
  });

  it("says storage isn't keeping data when it is blocked or fails to open", async () => {
    expect.hasAssertions();
    const other = await fakeStorage();
    const blocked = await started(other.storage, false);
    expect(blocked.state().kept).toBe(false);
    const saved = createSavedData();
    run(saved, async () => {
      await settle();
      throw new Error("blocked");
    });
    await settle();
    await settle();
    expect(saved.state().kept).toBe(false);
    expect(saved.storage()).toBeNull();
  });

  it("loads nothing when stopped before storage opens", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [PRESETS_KEY]: { hit: "d20" } });
    const saved = createSavedData();
    const stop = run(saved, opened(fake.storage));
    stop();
    await settle();
    await settle();
    expect(saved.state().presets).toBeNull();
    expect(saved.storage()).toBeNull();
  });

  it("starts the backup reminder clock when unsaved data loads", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [CHARACTERS_KEY]: aria });
    const saved = await started(fake.storage);
    expect(saved.state().backupState).toStrictEqual({ unsavedSince: NOW });
    expect(fake.peek(BACKUP_STATE_KEY)).toStrictEqual({ unsavedSince: NOW });
  });

  it("hands over a backup when exporting, and marks the data as backed up", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [CHARACTERS_KEY]: aria });
    const saved = await started(fake.storage);
    const handed: unknown[] = [];
    await saved.exportBackup((backup) => {
      handed.push(backup.data.characters);
    });
    expect(handed).toStrictEqual([aria]);
    const data = { characters: aria, globalPresets: {}, settings: DEFAULT_SETTINGS };
    expect(saved.state().backupState).toStrictEqual({ exported: fingerprint(data) });
  });

  it("replaces everything when importing a backup", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage();
    const saved = await started(fake.storage);
    const source = await fakeStorage({
      [CHARACTERS_KEY]: aria,
      [PRESETS_KEY]: { hit: "d20" },
      [SETTINGS_KEY]: { keypad: "on" },
      [ROLL_LOG_KEY]: [entry(1)],
    });
    const backup = await buildBackup(source.storage, { rollLog: true });
    await saved.importBackup(backup);
    expect(saved.state()).toMatchObject({
      roster: aria,
      presets: { hit: "d20" },
      settings: { keypad: "on" },
      entries: [entry(1)],
      backupState: { exported: fingerprint(backup.data) },
    });
    expect(fake.peek(CHARACTERS_KEY)).toStrictEqual(aria);
  });

  it("shows what storage still holds when adding from a file fails to save", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [PRESETS_KEY]: { mine: "d6" } });
    const saved = await started(fake.storage);
    fake.failing.add(CHARACTERS_KEY);
    const failure = await failureOf(
      saved.addFrom({ characters: aria.characters, globalPresets: { theirs: "d8" } }, none),
    );
    expect(failure).toStrictEqual(new Error("quota"));
    expect(saved.state().presets).toStrictEqual({ mine: "d6", theirs: "d8" });
  });

  it("brings in a file's presets and characters when adding from it", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage();
    const saved = await started(fake.storage);
    const result = await saved.addFrom(
      { characters: aria.characters, globalPresets: { hit: "d20" } },
      none,
    );
    expect(result.counts.presetsAdded).toBe(1);
    expect(saved.state().presets).toStrictEqual({ hit: "d20" });
    expect(saved.state().roster?.characters.map((c) => c.name)).toContain("aria");
  });

  it("keeps changes in memory without storage, and refuses to import", async () => {
    expect.hasAssertions();
    const saved = createSavedData();
    await saved.changeRoster((r) => setVariable(r, DEFAULT_ROSTER.active, "str", 1, null));
    await saved.changePresetData((d) => ({ ...d, globalPresets: { hit: "d20" } }));
    saved.changeSettings({ ...DEFAULT_SETTINGS, keypad: "on" });
    expect(saved.state().roster?.characters[0]?.vars).toStrictEqual({ str: 1 });
    expect(saved.state().presets).toStrictEqual({ hit: "d20" });
    expect(saved.state().settings.keypad).toBe("on");
    const backup = await buildBackup(memoryStorage(), { rollLog: false });
    const failure = await failureOf(saved.importBackup(backup));
    expect(failure).toStrictEqual(new Error("no storage"));
  });
});
