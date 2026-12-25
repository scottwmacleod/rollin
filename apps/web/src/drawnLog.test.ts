import { roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import { allDrawn, drawnAfter, drawsUnasked, newestDrawn, olderDrawn } from "./drawnLog";
import type { Entry } from "./Result";

function logOf(count: number, formula = "d6", first = 1): Entry[] {
  return Array.from({ length: count }, (_, i) => ({
    id: first + i,
    input: formula,
    report: roll(formula, () => 1),
  }));
}

describe("how much of the roll log is drawn", () => {
  it("draws a short log whole", () => {
    expect(newestDrawn([]).from).toBe(0);
    expect(newestDrawn(logOf(40)).from).toBe(0);
  });

  it("starts a long log with its newest rows and reaches the oldest in steps", () => {
    let drawn = newestDrawn(logOf(500));
    expect(drawn.from).toBe(460);
    let steps = 0;
    while (drawn.from > 0) {
      const next = olderDrawn(drawn);
      expect(next.from).toBeLessThan(drawn.from);
      drawn = next;
      steps += 1;
    }
    expect(steps).toBeLessThan(50);
  });

  it("counts the lines of a repeat, and always draws at least one entry", () => {
    expect(newestDrawn(logOf(500, "20x d6")).from).toBe(498);
    const heavy = newestDrawn(logOf(500, "100x d6"));
    expect(heavy.from).toBe(499);
    expect(olderDrawn(heavy).from).toBe(498);
  });

  it("draws a usual log unasked, and stops at 1000 lines of a heavy one", () => {
    const log = logOf(500, "d20, d6");
    expect(drawsUnasked({ entries: log, from: 1 })).toBe(true);
    const heavy = logOf(500, "100x d6");
    expect(drawsUnasked({ entries: heavy, from: 491 })).toBe(true);
    expect(drawsUnasked({ entries: heavy, from: 490 })).toBe(false);
  });

  it("keeps the same oldest row when a roll is added", () => {
    const log = logOf(200);
    const drawn = olderDrawn(newestDrawn(log));
    const next = [...log, ...logOf(1, "d6", 201)];
    expect(drawnAfter(drawn, next)).toStrictEqual({ entries: next, from: drawn.from });
    expect(drawnAfter(allDrawn(newestDrawn(log)), next).from).toBe(0);
  });

  it("keeps the same oldest row when a full log drops one", () => {
    const log = logOf(500);
    const next = [...log.slice(1), ...logOf(1, "d6", 501)];
    expect(drawnAfter(newestDrawn(log), next).from).toBe(459);
    expect(drawnAfter(allDrawn(newestDrawn(log)), next).from).toBe(0);
  });

  it("starts again from the newest rows when a whole log arrives", () => {
    const log = logOf(500);
    expect(drawnAfter(newestDrawn([]), log).from).toBe(460);
    expect(drawnAfter(allDrawn(newestDrawn(logOf(500))), log).from).toBe(460);
    expect(drawnAfter(newestDrawn(log), []).from).toBe(0);
  });
});
