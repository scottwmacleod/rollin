import type { Storage } from "./storage";

export const SETTINGS_KEY = "settings";
export type KeypadSetting = "auto" | "on" | "off";
export const KEYPAD_SETTINGS: readonly KeypadSetting[] = ["auto", "on", "off"];

export interface Settings {
  keypad: KeypadSetting;
  odds?: boolean;
}

export const DEFAULT_SETTINGS: Settings = { keypad: "auto" };

export function parseSettings(value: unknown): Settings {
  const saved = value as { keypad?: unknown; odds?: unknown } | null | undefined;
  return {
    keypad: KEYPAD_SETTINGS.find((option) => option === saved?.keypad) ?? DEFAULT_SETTINGS.keypad,
    ...(saved?.odds === true && { odds: true }),
  };
}

export async function loadSettings(storage: Storage): Promise<Settings> {
  return parseSettings(await storage.get<unknown>(SETTINGS_KEY));
}
