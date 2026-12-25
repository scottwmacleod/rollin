import { roll } from "@rollin/engine";
import type { Roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import {
  badgesOf,
  columnsFor,
  dieScale,
  drawnFirst,
  joinSigns,
  moodOf,
  startsSet,
} from "./bigRollLayout";
import type { Cell } from "./breakdown";
import { breakdown } from "./breakdown";

function rollsOf(formula: string, face: (sides: number) => number = () => 2): Roll[] {
  const report = roll(formula, face);
  if (!("ok" in report)) throw new Error(`${formula} didn't roll`);
  return report.ok.rolls;
}

const cellsOf = (formula: string): Cell[][] => rollsOf(formula).map((one) => breakdown(one));

const starts = (formula: string): number[] => {
  const rolls = rollsOf(formula);
  return [...rolls.keys()].filter((i) => startsSet(rolls, i));
};

describe("the big roll's layout", () => {
  it("dice shrink as the biggest roll holds more of them", () => {
    const scales = ["d6", "4d6", "8d6", "15d6", "40d6"].map((formula) =>
      dieScale(cellsOf(formula)),
    );
    expect(scales).toStrictEqual([1, 0.78, 0.6, 0.46, 0.36]);
  });

  it("repeats of a short set line up in columns, and nothing goes past three across", () => {
    expect(columnsFor(rollsOf("d20"))).toBe(1);
    expect(columnsFor(rollsOf("d20, d8"))).toBe(2);
    expect(columnsFor(rollsOf("3x d20, d8"))).toBe(2);
    expect(columnsFor(rollsOf("6x 4d6dl1"))).toBe(3);
  });

  it("each repeat of a set starts its own row, and repeats of one roll don't", () => {
    expect(starts("2x d20, d8, d6, d4")).toStrictEqual([0, 4]);
    expect(starts("3x d20, d8")).toStrictEqual([0, 2, 4]);
    expect(starts("6x 4d6dl1")).toStrictEqual([]);
  });

  it("a long list draws only the rolls near the top first, and fewer when each has many dice", () => {
    const first = ["d20", "18x 30d6", "100x d6", "100x 30d6", "100x 200d6"].map((formula) =>
      drawnFirst(cellsOf(formula)),
    );
    expect(first).toStrictEqual([1, 18, 18, 6, 6]);
  });

  it("a natural 20 is a hit and a natural 1 a miss, but not among more than three rolls", () => {
    expect(moodOf(rollsOf("d20+5", () => 20))).toBe("hit");
    expect(moodOf(rollsOf("d20+5", () => 1))).toBe("miss");
    expect(moodOf(rollsOf("d20+5", () => 9))).toBeUndefined();
    expect(moodOf(rollsOf("4x d20", () => 20))).toBeUndefined();
  });

  it("a natural 20 is named on its own roll", () => {
    expect(rollsOf("d20+5, d8", (sides) => sides).map((one) => badgesOf(one))).toStrictEqual([
      ["Natural 20"],
      [],
    ]);
  });

  it("signs and numbers next to each other share one piece, so they wrap as one", () => {
    const [cells = []] = cellsOf("d20+4+3");
    expect(joinSigns(cells).map((cell) => cell.type)).toStrictEqual(["term", "text"]);
  });
});
