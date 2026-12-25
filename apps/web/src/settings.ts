import type { Storage } from "./storage";

export const SETTINGS_KEY = "settings";
export type KeypadSetting = "auto" | "on" | "off";
export const KEYPAD_SETTINGS: readonly KeypadSetting[] = ["auto", "on", "off"];

export interface Settings {
  keypad: KeypadSetting;
}

export const DEFAULT_SETTINGS: Settings = { keypad: "auto" };

export function parseSettings(value: unknown): Settings {
  const saved = value as { keypad?: unknown } | null | undefined;
  return {
    keypad: KEYPAD_SETTINGS.find((option) => option === saved?.keypad) ?? DEFAULT_SETTINGS.keypad,
  };
}

export async function loadSettings(storage: Storage): Promise<Settings> {
  return parseSettings(await storage.get<unknown>(SETTINGS_KEY));
}
