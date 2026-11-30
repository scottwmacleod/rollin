import { describe, expect, it } from "vitest";

import type { Focusable, Overlays } from "./overlay";
import { closed, focusBack, NO_OVERLAY, opened } from "./overlay";

const element = (name: string) => ({ name, isConnected: true });

const none: Overlays<Focusable & { name: string }> = NO_OVERLAY;

describe("overlays", () => {
  it("opens one overlay at a time, so opening a dialog closes the side panel", () => {
    const side = opened(none, { type: "side" }, element("trigger"));
    const dialog = opened(side, { type: "character", mode: { kind: "new" } }, element("new"));
    expect(dialog.open).toStrictEqual({ type: "character", mode: { kind: "new" } });
    expect(closed(dialog, "side")).toBe(dialog);
  });

  it("returns focus to what was focused before the overlay opened", () => {
    const field = element("formula");
    const dialog = opened(none, { type: "variable", mode: { kind: "new" } }, field);
    const shut = closed(dialog, "variable");
    expect(shut.open).toStrictEqual({ type: "none" });
    expect(focusBack(shut, element("input"))).toBe(field);
  });

  it("falls back when what was focused has gone from the page", () => {
    const button = element("side button");
    const fallback = element("formula");
    const dialog = opened(none, { type: "preset", mode: { kind: "new", formula: "" } }, button);
    button.isConnected = false;
    expect(focusBack(closed(dialog, "preset"), fallback)).toBe(fallback);
    expect(focusBack(none, fallback)).toBe(fallback);
  });

  it("hands what opened the palette on to the dialog the palette opens", () => {
    const trigger = element("commands");
    const palette = opened(none, { type: "palette" }, trigger);
    const dialog = opened(palette, { type: "settings" }, element("palette row"));
    expect(dialog.from).toBe(trigger);
    expect(focusBack(closed(dialog, "settings"), null)).toBe(trigger);
  });

  it("hands what opened the side panel on to the dialog opened from it", () => {
    const trigger = element("characters");
    const side = opened(none, { type: "side" }, trigger);
    const dialog = opened(side, { type: "variable", mode: { kind: "new" } }, element("new"));
    expect(focusBack(closed(dialog, "variable"), null)).toBe(trigger);
  });

  it("ignores closing an overlay that isn't open", () => {
    const palette = opened(none, { type: "palette" }, element("commands"));
    expect(closed(palette, "clear-log")).toBe(palette);
    expect(closed(none, "palette")).toBe(none);
  });
});
