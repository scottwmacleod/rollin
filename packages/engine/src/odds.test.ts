import { describe, expect, it } from "vitest";

import type { DieSource, Odds, Roll } from "./index";
import { averageRoll, chanceBelow, hasDice, oddsOf, roll } from "./index";

const ROLLS = 10_000;
const LONG = `100d1000${"+d20".repeat(80)}`;

function steadyDice(): DieSource {
  let seed = 20_261_227;
  return (sides) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return 1 + Math.floor((seed / 2_147_483_647) * sides);
  };
}

function rollsOf(formula: string, dice: DieSource = () => 1): Roll[] {
  const report = roll(formula, dice, { character: { name: "aria", system: "dnd5e" } });
  if (!("ok" in report)) throw new Error(`${formula} didn't roll`);
  return report.ok.rolls;
}

function firstOf(formula: string, dice?: DieSource): Roll {
  const [first] = rollsOf(formula, dice);
  if (!first) throw new Error(`${formula} has no rolls`);
  return first;
}

function known(one: Roll | undefined): Odds {
  const odds = one && oddsOf(one);
  if (!odds) throw new Error(`${one?.formula ?? "no roll"} has no odds`);
  return odds;
}

function totalsOf(odds: Odds): number[] {
  const totals = [...odds.keys()];
  totals.sort((a, b) => a - b);
  return totals;
}

const rounded = (odds: Odds, outOf: number): [number | undefined, number[]] => {
  const totals = totalsOf(odds);
  return [
    totals[0],
    totals.map((total) => Math.round((odds.get(total) ?? 0) * outOf * 1000) / 1000),
  ];
};

function widestGap(formula: string): number {
  const odds = known(firstOf(formula));
  const dice = steadyDice();
  const seen = new Map<number, number>();
  for (let i = 0; i < ROLLS; i += 1) {
    const { total } = firstOf(formula, dice);
    seen.set(total, (seen.get(total) ?? 0) + 1);
  }
  let below = 0;
  let widest = 0;
  for (const total of totalsOf(odds)) {
    widest = Math.max(widest, Math.abs(below / ROLLS - chanceBelow(odds, total)));
    below += seen.get(total) ?? 0;
  }
  if (below !== ROLLS) throw new Error(`${formula} rolled totals the odds leave out`);
  return widest;
}

function withThree(formula: string): [Roll, Odds | undefined] {
  const report = roll(formula, () => 1, { character: { name: "aria", vars: { n: 3 } } });
  const [rolled] = "ok" in report ? report.ok.rolls : [];
  if (!rolled) throw new Error(`${formula} didn't roll`);
  return [rolled, oddsOf(rolled, { n: 3 })];
}

describe("the odds of a roll", () => {
  it("counts every way two dice can land", () => {
    expect(rounded(known(firstOf("2d6+3")), 36)).toStrictEqual([
      5,
      [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1],
    ]);
  });

  it("knows advantage favours high faces and disadvantage low ones", () => {
    expect(rounded(known(firstOf("d4adv")), 16)).toStrictEqual([1, [1, 3, 5, 7]]);
    expect(rounded(known(firstOf("d4dis")), 16)).toStrictEqual([1, [7, 5, 3, 1]]);
  });

  it("scores successes minus failures", () => {
    expect(rounded(known(firstOf("2d10>=8f1")), 100)).toStrictEqual([-2, [1, 12, 42, 36, 9]]);
  });

  it("doubles the dice of a critical hit's damage", () => {
    const [, damage] = rollsOf("d20, d4", (sides) => sides);
    expect(damage?.doubled).toBe(true);
    expect(rounded(known(damage), 16)).toStrictEqual([2, [1, 2, 3, 4, 3, 2, 1]]);
  });

  it("gives the average and the chance of rolling lower", () => {
    const odds = known(firstOf("d20+5"));
    expect(averageRoll(odds)).toBeCloseTo(15.5);
    expect(chanceBelow(odds, 6)).toBe(0);
    expect(chanceBelow(odds, 25)).toBeCloseTo(0.95);
    expect(chanceBelow(odds, 99)).toBeCloseTo(1);
  });

  it.each([
    "4d6dl1",
    "5d8dh2",
    "4d6kl2",
    "3d6!",
    "3d6!p",
    "4d6!!kh2",
    "2d6r1",
    "4d6r1kh3",
    "5d10!=10>=8f1",
    "3d6!p=6>=5",
    "3d10!!=10>=12",
    "4d6!!kh2>=5",
    "4d6kh3>=5",
    "10-2d4",
    "3d6/2",
    "2d4*2d4",
    "-(2d6)",
    "d%",
    "30d6+5d8+12",
    "200d20",
    "12d1000",
    "10d100!",
  ])("matches what the engine rolls for %s", (formula) => {
    expect(widestGap(formula)).toBeLessThan(0.02);
  });

  it.each([
    ["@n d6", "3d6"],
    ["2d@n", "2d3"],
    ["4d6kh@n", "4d6kh3"],
    ["5d10>=@n", "5d10>=3"],
  ])("uses the variable's value inside dice: %s", (formula, plain) => {
    const [rolled, odds] = withThree(formula);
    expect(odds).toStrictEqual(oddsOf(firstOf(plain)));
    expect(oddsOf(rolled)).toBeUndefined();
  });

  it("knows the only total when rerolls leave one face", () => {
    expect(rounded(known(firstOf("1000d2rr1", () => 2)), 1)).toStrictEqual([2000, [1]]);
  });

  it("leaves out what it can't work out quickly, and rolls with no dice", () => {
    for (const formula of ["3d6!kh2", "3d10000", "1/(d4-1)", LONG]) {
      expect(oddsOf(firstOf(formula, () => 2))).toBeUndefined();
    }
    expect(hasDice(firstOf("2+3"))).toBe(false);
    expect(hasDice(firstOf("d6"))).toBe(true);
  });
});
