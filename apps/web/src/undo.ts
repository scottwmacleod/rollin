import type { PresetData } from "./presets";

export interface Undo {
  message: string;
  restore: () => Promise<void> | void;
}

export const UNDO_WINDOW_MS = 10_000;

function sameData(a: PresetData, b: PresetData): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function undoTo(before: PresetData, after: PresetData): (now: PresetData) => PresetData {
  return (now) => (sameData(now, after) ? before : now);
}

export async function changeUndoably(
  change: (apply: (data: PresetData) => PresetData) => Promise<void>,
  message: string,
  apply: (data: PresetData) => PresetData,
): Promise<Undo | null> {
  const seen: { before?: PresetData; after?: PresetData } = {};
  await change((data) => {
    const after = apply(data);
    seen.before = data;
    seen.after = after;
    return after;
  });
  const { before, after } = seen;
  if (before === undefined || after === undefined) return null;
  return {
    message,
    restore: async () => {
      await change(undoTo(before, after));
    },
  };
}
