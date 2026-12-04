import { roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import { hasContent } from "./backup";
import { cleanRoster, setVariable } from "./characters";
import { SAMPLE_CHARACTER as mira, SAMPLE_ROSTER } from "./sample";
import { DEFAULT_SETTINGS } from "./settings";

describe("sample roster", () => {
  it("keeps an empty default character beside the active sample", () => {
    expect(SAMPLE_ROSTER.characters.map((c) => c.name)).toStrictEqual(["default", "mira"]);
    expect(mira).toMatchObject({ title: "Mira", system: "dnd5e" });
  });

  it("survives cleaning unchanged, so every saved part is valid", () => {
    expect(cleanRoster(SAMPLE_ROSTER)).toStrictEqual(SAMPLE_ROSTER);
  });

  it("has presets that all roll against the sample's variables", () => {
    const reports = Object.values(mira.presets).map((formula) =>
      roll(formula, () => 1, { character: mira }),
    );
    expect(reports).toHaveLength(4);
    expect(reports.every((report) => "ok" in report)).toBe(true);
  });

  it("doesn't count as something to back up until it's changed", () => {
    const data = { characters: SAMPLE_ROSTER, globalPresets: {}, settings: DEFAULT_SETTINGS };
    expect(hasContent(data)).toBe(false);
    const changed = setVariable(SAMPLE_ROSTER, "mira", "str", 5);
    expect(hasContent({ ...data, characters: changed })).toBe(true);
  });
});
