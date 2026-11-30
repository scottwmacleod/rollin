import { roll, scriptedDice } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import { errorText, namedFor } from "./errorText";

function errorOf(line: string) {
  const report = roll(line, scriptedDice([]), { globalPresets: { fireball: "8d6" } });
  if (!("error" in report)) throw new Error(`expected ${line} to fail`);
  return report.error;
}

describe("plain-language errors", () => {
  it("a formula that stops after a sign says what to add, with an example", () => {
    expect(errorText(errorOf("2d6+"))).toBe(
      "The formula stops too soon. Add a number or dice after the last sign, like 2d6+3.",
    );
  });

  it("a bare word where a number belongs is read as a variable missing its @", () => {
    expect(errorText(errorOf("1d20+str"))).toBe("Variables start with @. Try 1d20+@str.");
  });

  it("a word that is neither a formula nor a preset says so plainly", () => {
    expect(errorText(errorOf("banana"))).toBe("“banana” isn’t a formula or one of your presets.");
  });

  it("an unknown variable names the character that lacks it", () => {
    expect(errorText(errorOf("1d20+@str"))).toBe("default has no variable called @str yet.");
  });

  it("any other mistake keeps the engine's own explanation, as a sentence", () => {
    expect(errorText(errorOf("2d6 3"))).toBe(
      "Expected ',' or the end of the formula, found number 3.",
    );
  });

  it("a modifier typo isn't mistaken for a missing @", () => {
    expect(errorText(errorOf("4d6k"))).not.toContain("@");
    expect(errorText(errorOf("d20 str"))).not.toContain("@");
  });

  it("only a formula that ends after a sign is told it stops too soon", () => {
    expect(errorText(errorOf("2d6 + d"))).not.toContain("stops too soon");
    expect(errorText(errorOf("3d6r"))).not.toContain("stops too soon");
  });

  it("a stored report from an older version keeps its own message", () => {
    const stored = { message: "dice per term cap (1000) exceeded by '1001d6'" };
    expect(errorText(stored)).toBe("Dice per term cap (1000) exceeded by '1001d6'.");
  });

  it("a missing variable names the character by its full name", () => {
    expect(errorText(namedFor(errorOf("1d20+@str"), "default", "Aria Moonwhisper"))).toBe(
      "Aria Moonwhisper has no variable called @str yet.",
    );
  });
});
