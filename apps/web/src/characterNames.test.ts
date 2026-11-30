import { describe, expect, it } from "vitest";

import { handleFrom, nameProblem } from "./characterNames";
import {
  activeCharacter,
  addCharacter,
  characterTitle,
  cleanRoster,
  DEFAULT_ROSTER,
  saveCharacter,
  setCharacterTitle,
} from "./characters";

describe("free-text character names", () => {
  it("a full name gets a lowercase handle with dashes", () => {
    expect(handleFrom("Grog Strongjaw")).toBe("grog-strongjaw");
    expect(handleFrom("  Zoë  O'Brien ")).toBe("zoe-o-brien");
  });

  it("a name that starts with a number or reads as dice still gets a valid handle", () => {
    expect(handleFrom("3rd Wizard")).toBe("c-3rd-wizard");
    expect(handleFrom("D6")).toBe("d6-pc");
  });

  it("a name with no letters or digits has no handle", () => {
    expect(handleFrom("!!!")).toBeNull();
    expect(handleFrom("")).toBeNull();
  });

  it("a character shows its full name, or its handle when it has none", () => {
    const roster = setCharacterTitle(
      addCharacter(DEFAULT_ROSTER, "grog"),
      "grog",
      "Grog Strongjaw",
    );
    expect(characterTitle(activeCharacter(roster))).toBe("Grog Strongjaw");
    expect(characterTitle({ name: "aria", vars: {}, presets: {} })).toBe("aria");
  });

  it("a full name that matches the handle isn't stored twice", () => {
    const roster = setCharacterTitle(addCharacter(DEFAULT_ROSTER, "aria"), "aria", "aria");
    expect(activeCharacter(roster)).toStrictEqual({
      name: "aria",
      vars: {},
      presets: {},
    });
  });

  it("a saved full name survives a reload, and a bad one is dropped", () => {
    const roster = cleanRoster({
      active: "grog",
      characters: [
        { name: "grog", title: "  Grog Strongjaw ", vars: {}, presets: {} },
        { name: "aria", title: 7, vars: {}, presets: {} },
        { name: "bo", title: "x".repeat(200), vars: {}, presets: {} },
      ],
    });
    expect(roster.characters.map((c) => c.title)).toStrictEqual([
      "Grog Strongjaw",
      undefined,
      undefined,
    ]);
  });

  it("a handle already in use gets the next free number", () => {
    expect(handleFrom("Grog", new Set(["grog", "grog-2"]))).toBe("grog-3");
  });

  it("a name in another alphabet still gets a handle", () => {
    expect(handleFrom("Иван")).toBe("character");
    expect(handleFrom("李", new Set(["character"]))).toBe("character-2");
  });

  it("two characters can't share a name, in any case, when creating or editing", () => {
    const roster = setCharacterTitle(addCharacter(DEFAULT_ROSTER, "grog"), "grog", "Grog");
    expect(nameProblem("grog", roster, null)).toBe("There's already a character called Grog.");
    expect(nameProblem("GROG", roster, "default")).toBe("There's already a character called Grog.");
    expect(nameProblem("Grog", roster, "grog")).toBeNull();
  });

  it("a name needs at least one letter or number, and can't be empty when editing", () => {
    expect(nameProblem("!!!", DEFAULT_ROSTER, "default")).toBe(
      "Use at least one letter or number.",
    );
    expect(nameProblem("", DEFAULT_ROSTER, "default")).toBe("Give the character a name.");
    expect(nameProblem("", DEFAULT_ROSTER, null)).toBeNull();
  });

  it("a new character never takes over one that already has its handle", () => {
    const grog = saveCharacter(DEFAULT_ROSTER, { from: null, rules: {}, title: "Grog" });
    const again = saveCharacter(grog, { from: null, rules: { system: "dnd5e" }, title: "GROG!" });
    expect(again.characters.map((c) => [c.name, c.title, c.system])).toStrictEqual([
      ["default", undefined, undefined],
      ["grog", "Grog", undefined],
      ["grog-2", "GROG!", "dnd5e"],
    ]);
    expect(again.active).toBe("grog-2");
  });
});
