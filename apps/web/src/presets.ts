import type { Roster } from "./characters";
import { cleanPresets, cleanRoster, removeCharacterPreset, setCharacterPreset } from "./characters";
import type { Storage } from "./storage";

export const PRESETS_KEY = "globalPresets";

export type PresetMap = Record<string, string>;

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
    ...Object.entries(own).map(([name, formula]): PresetEntry => ({
      name,
      formula,
      scope: "character",
    })),
    ...Object.entries(global)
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

export function changedParts(
  before: PresetData,
  after: PresetData,
): { presets?: PresetMap; roster?: Roster } {
  return {
    ...(after.globalPresets !== before.globalPresets && { presets: after.globalPresets }),
    ...(after.roster !== before.roster && { roster: cleanRoster(after.roster) }),
  };
}
