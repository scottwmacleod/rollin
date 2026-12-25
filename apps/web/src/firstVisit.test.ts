import { roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import type { Roster } from "./characters";
import { CHARACTERS_KEY, DEFAULT_ROSTER, setVariable } from "./characters";
import { PRESETS_KEY } from "./presets";
import { ROLL_LOG_KEY } from "./rollLog.ts";
import { startedWith } from "./storage/fake";

const sample: Roster = {
  active: "mira",
  characters: [
    { name: "default", vars: {}, presets: {} },
    { name: "mira", vars: { str: 4 }, presets: { hit: "d20+@str" } },
  ],
};

async function firstStart(initial: Record<string, unknown> = {}) {
  const started = await startedWith(initial, () => 1000, sample);
  return started;
}

describe("first visit", () => {
  it("shows the first-visit roster and saves it when nothing is stored yet", async () => {
    expect.hasAssertions();
    const { fake, saved } = await firstStart();
    expect(saved.state().roster).toStrictEqual(sample);
    expect(fake.peek(CHARACTERS_KEY)).toStrictEqual(sample);
  });

  it("keeps a stored roster, even one that's only the default character", async () => {
    expect.hasAssertions();
    const { saved } = await firstStart({ [CHARACTERS_KEY]: DEFAULT_ROSTER });
    expect(saved.state().roster).toStrictEqual(DEFAULT_ROSTER);
  });

  it("leaves out the sample for someone who already has rolls", async () => {
    expect.hasAssertions();
    const { fake, saved } = await firstStart({
      [ROLL_LOG_KEY]: [{ id: 1, input: "3", report: roll("3", () => 1) }],
    });
    expect(saved.state().roster).toStrictEqual(DEFAULT_ROSTER);
    expect(fake.peek(CHARACTERS_KEY)).toBeUndefined();
  });

  it("leaves out the sample for someone who already has shared presets", async () => {
    expect.hasAssertions();
    const { fake, saved } = await firstStart({ [PRESETS_KEY]: { hit: "d20" } });
    expect(saved.state().roster).toStrictEqual(DEFAULT_ROSTER);
    expect(fake.peek(CHARACTERS_KEY)).toBeUndefined();
  });

  it("keeps the sample when a character is changed straight after the first visit", async () => {
    expect.hasAssertions();
    const { saved } = await firstStart();
    await saved.changeRoster((roster) => setVariable(roster, "mira", "dex", 2));
    expect(saved.state().roster?.characters.map((c) => c.name)).toStrictEqual(["default", "mira"]);
  });
});
