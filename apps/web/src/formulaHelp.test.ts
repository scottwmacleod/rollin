import { roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import { FORMULA_HELP, HELP_CHARACTER } from "./formulaHelp";

const middle = (sides: number): number => Math.ceil(sides / 2);
const examples = FORMULA_HELP.flatMap((section) => section.rows.map((row) => row.formula));

describe("formula help", () => {
  it.each(examples)("the help example %s rolls without an error", (formula) => {
    const report = roll(formula, middle, { character: HELP_CHARACTER });
    expect(report).toHaveProperty("ok");
  });

  it("every section has a title and at least one example", () => {
    for (const section of FORMULA_HELP) {
      expect(section.title).not.toBe("");
      expect(section.rows.length).toBeGreaterThan(0);
    }
  });

  it("no example appears twice", () => {
    expect(new Set(examples).size).toBe(examples.length);
  });
});
