import { describe, expect, it, test } from "vitest";

import { cleanPresets } from "./characters";
import type { PresetData } from "./presets";
import { effectivePresets, presetRemoved, presetSaved } from "./presets";

test("cleanPresets keeps only text formulas", () => {
  expect(cleanPresets({ a: "d6", b: 3, c: null })).toEqual({ a: "d6" });
  expect(cleanPresets(["d6"])).toEqual({});
  expect(cleanPresets(undefined)).toEqual({});
});

test("presets list in name order", () => {
  const listed = effectivePresets({ zap: "d4", attack: "d20" }, { bolt: "d8" });
  expect(listed.map((preset) => preset.name)).toEqual(["attack", "bolt", "zap"]);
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
    const result = presetSaved(
      data,
      { character: "aria", name: "heal", scope: "global", formula: "2d4" },
      null,
    );
    expect(result.globalPresets).toStrictEqual({ hit: "d20", dmg: "d8", heal: "2d4" });
    expect(result.roster).toBe(data.roster);
  });

  it("adds and renames a character's own preset, leaving others alone", () => {
    const result = presetSaved(
      data,
      { character: "aria", name: "stab", scope: "character", formula: "4d6" },
      { name: "sneak", scope: "character" },
    );
    expect(own(result, "aria")).toStrictEqual({ stab: "4d6" });
    expect(own(result, "bo")).toStrictEqual({ sneak: "1d6" });
    expect(result.globalPresets).toBe(data.globalPresets);
  });

  it("moves a global preset onto the character in one change", () => {
    const result = presetSaved(
      data,
      { character: "aria", name: "hit", scope: "character", formula: "d20+5" },
      { name: "hit", scope: "global" },
    );
    expect(result.globalPresets).toStrictEqual({ dmg: "d8" });
    expect(own(result, "aria")).toStrictEqual({ sneak: "3d6", hit: "d20+5" });
  });

  it("moves a character's preset to the global presets in one change", () => {
    const result = presetSaved(
      data,
      { character: "aria", name: "sneak", scope: "global", formula: "3d6" },
      { name: "sneak", scope: "character" },
    );
    expect(result.globalPresets).toStrictEqual({ hit: "d20", dmg: "d8", sneak: "3d6" });
    expect(own(result, "aria")).toStrictEqual({});
  });

  it("removes a global preset or the active character's own preset", () => {
    expect(
      presetRemoved(data, { character: "aria", name: "hit", scope: "global" }).globalPresets,
    ).toStrictEqual({
      dmg: "d8",
    });
    const result = presetRemoved(data, { character: "aria", name: "sneak", scope: "character" });
    expect(own(result, "aria")).toStrictEqual({});
    expect(own(result, "bo")).toStrictEqual({ sneak: "1d6" });
  });
});
