import { describe, expect, it } from "vitest";

import { hintText } from "./hints";

describe("hints", () => {
  it("hints read as plain sentences, with no 'hint:' prefix or command-line syntax", () => {
    expect(hintText({ kind: "did_you_mean", name: "fireball" })).toBe(
      "Did you mean the preset “fireball”?",
    );
    expect(hintText({ kind: "use_multiplication", suggestion: "2*3" })).toBe(
      "Use * to multiply. Did you mean 2*3?",
    );
  });

  it("the presets hint points to the row of presets", () => {
    expect(hintText({ kind: "list_presets" })).toBe("Your presets are above the formula box.");
  });
});
