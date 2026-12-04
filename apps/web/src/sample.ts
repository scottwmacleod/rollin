import { DEFAULT_CHARACTER } from "@rollin/engine";

import type { Character, Roster } from "./characters";
import { DEFAULT_ROSTER } from "./characters";

export const SAMPLE_CHARACTER: Character = {
  name: "mira",
  title: "Mira",
  vars: { str: 4, dex: 2, prof: 3 },
  presets: {
    "ability-scores": "6x 4d6dl1",
    longbow: "d20+@dex+@prof # attack, d8+@dex # damage",
    longsword: "d20+@str+@prof # attack, d8+@str # damage",
    stealth: "d20adv+@dex # stealth",
  },
  system: "dnd5e",
};

export const SAMPLE_ROSTER: Roster = {
  active: SAMPLE_CHARACTER.name,
  characters: [{ name: DEFAULT_CHARACTER, vars: {}, presets: {} }, SAMPLE_CHARACTER],
};

export function isUntouchedSample(roster: Roster): boolean {
  return JSON.stringify(roster) === JSON.stringify(SAMPLE_ROSTER);
}

export function isFirstVisit(storedRoster: unknown, rolls: number, presets: number): boolean {
  return storedRoster === undefined && rolls === 0 && presets === 0;
}

export function firstVisitRoster(): Roster {
  const tested = import.meta.env.MODE === "e2e";
  if (tested && Reflect.get(globalThis, "rollinTestSample") !== true) return DEFAULT_ROSTER;
  return SAMPLE_ROSTER;
}
