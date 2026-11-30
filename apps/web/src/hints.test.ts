import { describe, expect, it } from "vitest";

import { hintText } from "./hints";

describe("hints", () => {
  it("hints read as plain sentences, with no 'hint:' prefix or command-line syntax", () => {
    expect(hintText({ kind: "did_you_mean", name: "fireball" }, "sidebar")).toBe(
      "Did you mean the preset “fireball”?",
    );
    expect(hintText({ kind: "use_multiplication", suggestion: "2*3" }, "sidebar")).toBe(
      "Use * to multiply. Did you mean 2*3?",
    );
    expect(hintText({ kind: "use_help_flag" }, "sidebar")).toBe(
      "Open the command palette to see everything you can do.",
    );
  });

  it("the presets hint points to where presets are on this screen", () => {
    expect(hintText({ kind: "list_presets" }, "sidebar")).toBe("Your presets are in the sidebar.");
    expect(hintText({ kind: "list_presets" }, "menu")).toBe(
      "Your presets are in the character menu at the top.",
    );
  });
});
