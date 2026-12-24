import { afterEach, describe, expect, it } from "vitest";

import type { Roster } from "./characters";
import { addCharacter, CHARACTERS_KEY, DEFAULT_ROSTER } from "./characters";
import { PRESETS_KEY, presetSaved } from "./presets";
import type { SavedData } from "./savedData";
import { createSavedData } from "./savedData";
import { fakeStorage, opened, settle } from "./storage/fake";

const aria: Roster = {
  active: "aria",
  characters: [{ name: "aria", vars: {}, presets: { sneak: "3d6" } }],
};

const stops: (() => void)[] = [];

async function startedWith(initial: Record<string, unknown>) {
  const fake = await fakeStorage(initial);
  const saved: SavedData = createSavedData();
  stops.push(saved.start(opened(fake.storage)));
  await settle();
  await settle();
  return { fake, saved };
}

describe("changing presets and characters together", () => {
  afterEach(() => {
    for (const stop of stops.splice(0)) stop();
  });

  it("moves a global preset onto a character in both stores", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedWith({
      [PRESETS_KEY]: { hit: "d20" },
      [CHARACTERS_KEY]: aria,
    });
    await saved.changePresetData((data) =>
      presetSaved(
        data,
        { character: "aria", name: "hit", scope: "character", formula: "d20+5" },
        { name: "hit", scope: "global" },
      ),
    );
    expect(fake.peek(PRESETS_KEY)).toStrictEqual({});
    expect(fake.peek(CHARACTERS_KEY)).toStrictEqual({
      active: "aria",
      characters: [{ name: "aria", vars: {}, presets: { sneak: "3d6", hit: "d20+5" } }],
    });
    expect(saved.state().presets).toStrictEqual({});
  });

  it("keeps the moved preset somewhere when the second save fails", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedWith({
      [PRESETS_KEY]: { hit: "d20" },
      [CHARACTERS_KEY]: aria,
    });
    fake.failing.add(CHARACTERS_KEY);
    await saved.changePresetData((data) =>
      presetSaved(
        data,
        { character: "aria", name: "hit", scope: "character", formula: "d20" },
        { name: "hit", scope: "global" },
      ),
    );
    expect(fake.peek(PRESETS_KEY)).toStrictEqual({ hit: "d20" });
    expect(saved.state().kept).toBe(false);
  });

  it("keeps a preset on its character when saving it for everyone fails", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedWith({ [CHARACTERS_KEY]: aria });
    fake.failing.add(PRESETS_KEY);
    await saved.changePresetData((data) =>
      presetSaved(
        data,
        { character: "aria", name: "sneak", scope: "global", formula: "3d6" },
        { name: "sneak", scope: "character" },
      ),
    );
    expect(fake.peek(CHARACTERS_KEY)).toStrictEqual(aria);
    expect(saved.state().kept).toBe(false);
  });

  it("builds on what is saved, so a character added in another tab survives", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedWith({ [CHARACTERS_KEY]: DEFAULT_ROSTER });
    await fake.storage.set(CHARACTERS_KEY, addCharacter(DEFAULT_ROSTER, "aria"));
    await saved.changeRoster((roster) => addCharacter(roster, "bo"));
    expect(saved.state().roster?.characters.map((c) => c.name)).toStrictEqual([
      "default",
      "aria",
      "bo",
    ]);
  });

  it("leaves unsaved presets alone when only a character changes", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedWith({ [CHARACTERS_KEY]: aria });
    fake.failing.add(PRESETS_KEY);
    await saved.changePresetData((data) => ({ ...data, globalPresets: { hit: "d20" } }));
    fake.failing.delete(PRESETS_KEY);
    await saved.changeRoster((roster) => addCharacter(roster, "bo"));
    expect(saved.state().presets).toStrictEqual({ hit: "d20" });
  });
});
