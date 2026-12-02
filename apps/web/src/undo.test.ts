import { describe, expect, it } from "vitest";

import type { PresetData } from "./presets";
import { changeUndoably, undoTo } from "./undo";

const before: PresetData = {
  globalPresets: { hit: "d20+5" },
  roster: { active: "default", characters: [{ name: "default", vars: { str: 3 }, presets: {} }] },
};
const after: PresetData = { ...before, globalPresets: {} };

describe("undoing a change to presets and characters", () => {
  it("puts the data back when nothing has changed since", () => {
    expect(undoTo(before, after)(structuredClone(after))).toStrictEqual(before);
  });

  it("leaves the data alone when something changed since", () => {
    const later: PresetData = { ...after, globalPresets: { dmg: "d8" } };
    expect(undoTo(before, after)(later)).toBe(later);
  });

  it("records a change so it can be put back", async () => {
    expect.hasAssertions();
    let stored = before;
    const change = async (apply: (data: PresetData) => PresetData): Promise<void> => {
      stored = apply(structuredClone(stored));
      await Promise.resolve();
    };
    const undo = await changeUndoably(change, "Deleted preset hit.", () => after);
    expect(stored).toStrictEqual(after);
    expect(undo?.message).toBe("Deleted preset hit.");
    await undo?.restore();
    expect(stored).toStrictEqual(before);
  });
});
