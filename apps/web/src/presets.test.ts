import { describe, expect, it, test } from "vitest";

import type { PresetData } from "./presets";
import {
  cleanPresets,
  loadPresets,
  PRESETS_KEY,
  presetRemoved,
  presetSaved,
  sortedPresets,
  updatePresets,
} from "./presets";
import { memoryStorage } from "./storage";

test("cleanPresets keeps only text formulas", () => {
  expect(cleanPresets({ a: "d6", b: 3, c: null })).toEqual({ a: "d6" });
  expect(cleanPresets(["d6"])).toEqual({});
  expect(cleanPresets(undefined)).toEqual({});
});

test("presets list in name order", () => {
  expect(sortedPresets({ zap: "d4", attack: "d20", Bolt: "d8" }).map(([n]) => n)).toEqual([
    "Bolt",
    "attack",
    "zap",
  ]);
});

test("updatePresets builds on what is saved, so another tab's preset survives", async () => {
  const storage = memoryStorage();
  await storage.set(PRESETS_KEY, { attack: "d20+5" });
  const saved = await updatePresets(storage, (p) => ({ ...p, smite: "2d8" }));
  expect(saved).toEqual({ attack: "d20+5", smite: "2d8" });
  expect(await loadPresets(storage)).toEqual(saved);
});

function own(result: PresetData, name: string) {
  return result.roster.characters.find((c) => c.name === name)?.presets;
}

describe("saving and removing a preset", () => {
  const data: PresetData = {
    globalPresets: { hit: "d20", dmg: "d8" },
    roster: {
      active: "aria",
      characters: [
        { name: "aria", vars: {}, presets: { sneak: "3d6" } },
        { name: "bo", vars: {}, presets: { sneak: "1d6" } },
      ],
    },
  };

  it("adds a new global preset", () => {
    const result = presetSaved(data, { name: "heal", scope: "global", formula: "2d4" }, null);
    expect(result.globalPresets).toStrictEqual({ hit: "d20", dmg: "d8", heal: "2d4" });
    expect(result.roster).toBe(data.roster);
  });

  it("adds and renames the active character's own preset, leaving others alone", () => {
    const result = presetSaved(
      data,
      { name: "stab", scope: "character", formula: "4d6" },
      { name: "sneak", scope: "character" },
    );
    expect(own(result, "aria")).toStrictEqual({ stab: "4d6" });
    expect(own(result, "bo")).toStrictEqual({ sneak: "1d6" });
    expect(result.globalPresets).toBe(data.globalPresets);
  });

  it("moves a global preset onto the character in one change", () => {
    const result = presetSaved(
      data,
      { name: "hit", scope: "character", formula: "d20+5" },
      { name: "hit", scope: "global" },
    );
    expect(result.globalPresets).toStrictEqual({ dmg: "d8" });
    expect(own(result, "aria")).toStrictEqual({ sneak: "3d6", hit: "d20+5" });
  });

  it("moves a character's preset to the global presets in one change", () => {
    const result = presetSaved(
      data,
      { name: "sneak", scope: "global", formula: "3d6" },
      { name: "sneak", scope: "character" },
    );
    expect(result.globalPresets).toStrictEqual({ hit: "d20", dmg: "d8", sneak: "3d6" });
    expect(own(result, "aria")).toStrictEqual({});
  });

  it("removes a global preset or the active character's own preset", () => {
    expect(presetRemoved(data, { name: "hit", scope: "global" }).globalPresets).toStrictEqual({
      dmg: "d8",
    });
    const result = presetRemoved(data, { name: "sneak", scope: "character" });
    expect(own(result, "aria")).toStrictEqual({});
    expect(own(result, "bo")).toStrictEqual({ sneak: "1d6" });
  });
});
