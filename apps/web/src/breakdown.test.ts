import { roll, scriptedDice } from "@rollin/engine";
import { describe, expect, it, test } from "vitest";

import { breakdown, type Cell, naturalOf } from "./breakdown";

function firstRoll(line: string, faces: { sides: number; face: number }[], vars = {}) {
  const report = roll(line, scriptedDice(faces), { character: { name: "mira", vars } });
  if (!("ok" in report)) throw new Error("expected a roll");
  const first = report.ok.rolls[0];
  if (!first) throw new Error("expected a roll");
  return first;
}

function read(cells: Cell[]): string[] {
  return cells.map((cell) =>
    cell.type === "text"
      ? cell.text
      : `${cell.term}: ${cell.dice.map((d) => `${d.value}${d.mark ? ` ${d.mark}` : ""}`).join(", ")}`,
  );
}

const d6 = (face: number) => ({ sides: 6, face });

test("each dice group is its term and dice, in written order, with the operators and brackets between", () => {
  const r = firstRoll("2d6 + (d8 - 1)", [d6(4), d6(5), { sides: 8, face: 3 }]);
  expect(read(breakdown(r))).toEqual(["2d6: 4, 5", "+", "(", "d8: 3", "-", "1", ")"]);
});

test("rerolled and dropped dice stay on the line, marked; the die that exploded is marked, not the one it added", () => {
  expect(read(breakdown(firstRoll("2d6r1", [d6(1), d6(4), d6(5)])))).toEqual([
    "2d6r1: 1 rerolled, 4, 5",
  ]);
  expect(read(breakdown(firstRoll("2d6!", [d6(6), d6(3), d6(2)])))).toEqual([
    "2d6!: 6 exploded, 3, 2",
  ]);
  expect(read(breakdown(firstRoll("1d6!", [d6(6), d6(6), d6(1)])))).toEqual([
    "1d6!: 6 exploded, 6 exploded, 1",
  ]);
  expect(read(breakdown(firstRoll("1d6!!", [d6(6), d6(2)])))).toEqual(["1d6!!: 8 exploded"]);
  expect(read(breakdown(firstRoll("3d6dl1", [d6(2), d6(5), d6(4)])))).toEqual([
    "3d6dl1: 2 dropped, 5, 4",
  ]);
});

test("a formula without dice has no line", () => {
  expect(breakdown(firstRoll("3+4", []))).toEqual([]);
});

const d20 = (face: number) => ({ sides: 20, face });

describe("natural 20s and 1s", () => {
  it("calls a lone kept d20 that lands on 20 or 1 a natural", () => {
    expect(naturalOf(firstRoll("1d20+5", [d20(20)]))).toBe(20);
    expect(naturalOf(firstRoll("d20", [d20(1)]))).toBe(1);
    expect(naturalOf(firstRoll("2d20kh1+3", [d20(4), d20(20)]))).toBe(20);
  });

  it("finds a natural 20 when a variable sets the die size", () => {
    expect(naturalOf(firstRoll("d@size", [d20(20)], { size: 20 }))).toBe(20);
  });

  it("calls anything else not a natural", () => {
    expect(naturalOf(firstRoll("1d20+5", [d20(12)]))).toBeNull();
    expect(naturalOf(firstRoll("2d20", [d20(20), d20(3)]))).toBeNull();
    expect(naturalOf(firstRoll("2d20kh1", [d20(20), d20(1)]))).toBe(20);
    expect(naturalOf(firstRoll("1d6+1", [d6(1)]))).toBeNull();
  });
});
