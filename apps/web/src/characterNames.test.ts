import { describe, expect, it } from "vitest";

import { handleFrom } from "./characterNames";
import {
  activeCharacter,
  addCharacter,
  characterTitle,
  cleanRoster,
  DEFAULT_ROSTER,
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
});
