import { roll } from "@rollin/engine";
import { afterEach, describe, expect, it } from "vitest";

import type { Roster } from "./characters";
import { CHARACTERS_KEY, DEFAULT_ROSTER, setVariable } from "./characters";
import { PRESETS_KEY } from "./presets";
import { ROLL_LOG_KEY } from "./rollLog.ts";
import { createSavedData } from "./savedData";
import type { Storage } from "./storage";
import { fakeStorage, opened, settle } from "./storage/fake";

const sample: Roster = {
  active: "mira",
  characters: [
    { name: "default", vars: {}, presets: {} },
    { name: "mira", vars: { str: 4 }, presets: { hit: "d20+@str" } },
  ],
};

const running: (() => void)[] = [];

async function firstStart(storage: Storage) {
  const saved = createSavedData(() => 1000, sample);
  running.push(saved.start(opened(storage)));
  await settle();
  await settle();
  return saved;
}

describe("first visit", () => {
  afterEach(() => {
    for (const stop of running.splice(0)) stop();
  });

  it("shows the first-visit roster and saves it when nothing is stored yet", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage();
    const saved = await firstStart(fake.storage);
    expect(saved.state().roster).toStrictEqual(sample);
    expect(fake.peek(CHARACTERS_KEY)).toStrictEqual(sample);
  });

  it("keeps a stored roster, even one that's only the default character", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [CHARACTERS_KEY]: DEFAULT_ROSTER });
    const saved = await firstStart(fake.storage);
    expect(saved.state().roster).toStrictEqual(DEFAULT_ROSTER);
  });

  it("leaves out the sample for someone who already has rolls", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({
      [ROLL_LOG_KEY]: [{ id: 1, input: "3", report: roll("3", () => 1) }],
    });
    const saved = await firstStart(fake.storage);
    expect(saved.state().roster).toStrictEqual(DEFAULT_ROSTER);
    expect(fake.peek(CHARACTERS_KEY)).toBeUndefined();
  });

  it("leaves out the sample for someone who already has shared presets", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage({ [PRESETS_KEY]: { hit: "d20" } });
    const saved = await firstStart(fake.storage);
    expect(saved.state().roster).toStrictEqual(DEFAULT_ROSTER);
    expect(fake.peek(CHARACTERS_KEY)).toBeUndefined();
  });

  it("keeps the sample when a character is changed straight after the first visit", async () => {
    expect.hasAssertions();
    const fake = await fakeStorage();
    const saved = await firstStart(fake.storage);
    await saved.changeRoster((roster) => setVariable(roster, "mira", "dex", 2));
    expect(saved.state().roster?.characters.map((c) => c.name)).toStrictEqual(["default", "mira"]);
  });
});
