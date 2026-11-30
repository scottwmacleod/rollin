import { validatePresetName } from "@rollin/engine";

import type { Roster, Tally } from "./characters";
import { removeCharacterPreset, setCharacterPreset } from "./characters";
import type { Storage } from "./storage";

export const PRESETS_KEY = "globalPresets";

export type PresetMap = Record<string, string>;

export function cleanPresets(value: unknown, tally?: Tally): PresetMap {
  const out: PresetMap = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return out;
  for (const [name, formula] of Object.entries(value)) {
    if (typeof formula !== "string") continue;
    const checked = validatePresetName(name);
    if (!("name" in checked)) {
      if (tally) tally.skipped += 1;
    } else if (!Object.hasOwn(out, checked.name)) out[checked.name] = formula;
  }
  return out;
}

export function sortedPresets(presets: PresetMap): [name: string, formula: string][] {
  return Object.entries(presets).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

export type PresetScope = "character" | "global";

export interface PresetRef {
  name: string;
  scope: PresetScope;
}

export interface PresetData {
  globalPresets: PresetMap;
  roster: Roster;
}

function withoutGlobal(presets: PresetMap, name: string): PresetMap {
  return Object.fromEntries(Object.entries(presets).filter(([key]) => key !== name));
}

export interface CharacterPresetRef extends PresetRef {
  character: string;
}

export function presetRemoved(data: PresetData, ref: CharacterPresetRef): PresetData {
  if (ref.scope === "global") {
    return { ...data, globalPresets: withoutGlobal(data.globalPresets, ref.name) };
  }
  return { ...data, roster: removeCharacterPreset(data.roster, ref.character, ref.name) };
}

export function presetSaved(
  data: PresetData,
  saved: CharacterPresetRef & { formula: string },
  from: PresetRef | null,
): PresetData {
  const moved = from !== null && from.scope !== saved.scope;
  const before = moved ? presetRemoved(data, { ...from, character: saved.character }) : data;
  if (saved.scope === "global") {
    const kept =
      from === null || moved
        ? before.globalPresets
        : withoutGlobal(before.globalPresets, from.name);
    return { ...before, globalPresets: { ...kept, [saved.name]: saved.formula } };
  }
  const renamed = from !== null && !moved ? from.name : null;
  return {
    ...before,
    roster: setCharacterPreset(before.roster, saved.character, saved.name, saved.formula, renamed),
  };
}

export interface PresetEntry {
  name: string;
  formula: string;
  scope: PresetScope;
}

export function effectivePresets(global: PresetMap, own: PresetMap): PresetEntry[] {
  const entries: PresetEntry[] = [
    ...sortedPresets(own).map(([name, formula]): PresetEntry => ({
      name,
      formula,
      scope: "character",
    })),
    ...sortedPresets(global)
      .filter(([name]) => !Object.hasOwn(own, name))
      .map(([name, formula]): PresetEntry => ({ name, formula, scope: "global" })),
  ];
  return entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export async function loadPresets(storage: Storage): Promise<PresetMap> {
  return cleanPresets(await storage.get<PresetMap>(PRESETS_KEY));
}

export function dropsAPreset(before: PresetMap, after: PresetMap): boolean {
  return Object.keys(before).some((name) => !Object.hasOwn(after, name));
}
