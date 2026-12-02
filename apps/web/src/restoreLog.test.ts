import { roll } from "@rollin/engine";
import { afterEach, describe, expect, it } from "vitest";

import { ROLL_LOG_KEY } from "./rollLog.ts";
import type { SavedData } from "./savedData";
import { createSavedData } from "./savedData";
import { fakeStorage, opened, settle } from "./storage/fake";

const report = roll("3", () => 1);
const stops: (() => void)[] = [];

async function startedEmpty() {
  const fake = await fakeStorage({});
  const saved: SavedData = createSavedData();
  stops.push(saved.start(opened(fake.storage)));
  await settle();
  await settle();
  return { fake, saved };
}

describe("putting a cleared roll log back", () => {
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it("restores the rolls and saves them again", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedEmpty();
    saved.addRoll("3", report);
    saved.addRoll("3", report);
    await settle();
    const before = saved.state().entries;
    saved.clearLog();
    await settle();
    saved.restoreLog(before);
    await settle();
    expect(saved.state().entries).toStrictEqual(before);
    expect(fake.peek(ROLL_LOG_KEY)).toHaveLength(2);
  });

  it("puts the cleared rolls back ahead of rolls made since", async () => {
    expect.hasAssertions();
    const { saved } = await startedEmpty();
    saved.addRoll("3", report);
    await settle();
    const before = saved.state().entries;
    saved.clearLog();
    saved.addRoll("4", report);
    await settle();
    saved.restoreLog(before);
    await settle();
    expect(saved.state().entries.map((e) => e.input)).toStrictEqual(["3", "4"]);
    expect(new Set(saved.state().entries.map((e) => e.id)).size).toBe(2);
  });
});
