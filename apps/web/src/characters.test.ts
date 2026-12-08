import { describe, expect, it, test } from "vitest";

import {
  activeCharacter,
  addCharacter,
  cleanRoster,
  DEFAULT_ROSTER,
  removeCharacter,
  removeVariable,
  setCharacterPreset,
  setCharacterRules,
  setVariable,
  switchCharacter,
} from "./characters";
import { effectivePresets } from "./presets";

test("a roster always has a character and an active one", () => {
  expect(cleanRoster(undefined)).toEqual(DEFAULT_ROSTER);
  expect(cleanRoster({ active: "x", characters: [] })).toEqual(DEFAULT_ROSTER);
  const roster = cleanRoster({
    active: "gone",
    characters: [
      { name: "aria", vars: { str: 3, bad: "x", huge: 1e300 }, presets: { hit: "d20", no: 4 } },
      { name: "aria" },
      { name: "" },
      7,
    ],
  });
  expect(roster).toEqual({
    active: "aria",
    characters: [{ name: "aria", vars: { str: 3 }, presets: { hit: "d20" } }],
  });
});

test("creating a character switches to it; the last one is never deleted", () => {
  let roster = addCharacter(DEFAULT_ROSTER, "aria");
  expect(roster.active).toBe("aria");
  roster = removeCharacter(roster, "aria");
  expect(roster.active).toBe("default");
  expect(removeCharacter(roster, "default")).toBe(roster);
});

test("variables and presets belong to one character", () => {
  let roster = addCharacter(DEFAULT_ROSTER, "aria");
  roster = setVariable(roster, "aria", "str", 3);
  roster = setCharacterPreset(roster, "aria", "hit", "d20+@str");
  expect(activeCharacter(roster)).toEqual({
    name: "aria",
    vars: { str: 3 },
    presets: { hit: "d20+@str" },
  });
  expect(activeCharacter(switchCharacter(roster, "default")).vars).toEqual({});
  roster = setVariable(roster, "aria", "strength", 3, "str");
  expect(activeCharacter(roster).vars).toEqual({ strength: 3 });
  expect(activeCharacter(removeVariable(roster, "aria", "strength")).vars).toEqual({});
});

test("a character's preset shadows a global one of the same name", () => {
  expect(effectivePresets({ hit: "d20", zap: "d4" }, { hit: "d20+5", axe: "d12" })).toEqual([
    { name: "axe", formula: "d12", scope: "character" },
    { name: "hit", formula: "d20+5", scope: "character" },
    { name: "zap", formula: "d4", scope: "global" },
  ]);
});

describe("pathfinder 2e characters", () => {
  it("keeps the system and never a crit range", () => {
    let roster = addCharacter(DEFAULT_ROSTER, "valeros");
    roster = setCharacterRules(roster, "valeros", { system: "pf2e", critRange: 19 });
    expect(activeCharacter(roster)).toStrictEqual({
      name: "valeros",
      vars: {},
      presets: {},
      system: "pf2e",
    });
    expect(
      cleanRoster({ characters: [{ name: "v", system: "pf2e", critRange: 19 }] }).characters,
    ).toStrictEqual([{ name: "v", vars: {}, presets: {}, system: "pf2e" }]);
  });
});

test("a character's game system and crit range are kept, cleaned and cleared", () => {
  let roster = addCharacter(DEFAULT_ROSTER, "aria");
  roster = setCharacterRules(roster, "aria", { system: "dnd5e", critRange: 19 });
  expect(activeCharacter(roster)).toMatchObject({ system: "dnd5e", critRange: 19 });
  expect(cleanRoster(JSON.parse(JSON.stringify(roster)))).toEqual(roster);
  expect(
    setCharacterRules(roster, "aria", { system: "dnd5e", critRange: 20 }).characters[1],
  ).toEqual({ name: "aria", vars: {}, presets: {}, system: "dnd5e" });
  const messy = cleanRoster({
    characters: [
      { name: "x", system: "gurps", critRange: 1 },
      { name: "y", critRange: 2.5 },
    ],
  });
  expect(messy.characters).toEqual([
    { name: "x", vars: {}, presets: {} },
    { name: "y", vars: {}, presets: {} },
  ]);
  expect(setCharacterRules(roster, "aria", {}).characters[1]).toEqual({
    name: "aria",
    vars: {},
    presets: {},
  });
});
