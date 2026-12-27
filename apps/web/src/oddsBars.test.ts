import type { Roll } from "@rollin/engine";
import { oddsOf, roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import type { Bar } from "./oddsBars";
import { barPath, barsOf, chanceOfAtLeast, groupsOf, verdictOf } from "./oddsBars";

function rollsOf(formula: string, face = 2): Roll[] {
  const report = roll(formula, () => face);
  if (!("ok" in report)) throw new Error(`${formula} didn't roll`);
  return report.ok.rolls;
}

function oddsFor(formula: string) {
  const [first] = rollsOf(formula);
  const odds = first && oddsOf(first);
  if (!odds) throw new Error(`${formula} has no odds`);
  return odds;
}

const partsOf = (bars: Bar[]): string[] => bars.map((bar) => bar.part);

describe("the bars of an odds chart", () => {
  it("has one bar for each total, and marks yours and the ones it beat", () => {
    const bars = barsOf(oddsFor("d4+1"), [4]);
    expect(bars.map((bar) => bar.from)).toStrictEqual([2, 3, 4, 5]);
    expect(partsOf(bars)).toStrictEqual(["lower", "lower", "yours", "higher"]);
  });

  it("marks each of several totals and none as beaten", () => {
    expect(partsOf(barsOf(oddsFor("d4"), [1, 3, 3]))).toStrictEqual([
      "yours",
      "higher",
      "yours",
      "higher",
    ]);
  });

  it("groups totals when there are too many to draw, and keeps a flat die flat", () => {
    const bars = barsOf(oddsFor("d100"), [50]);
    expect(bars.length).toBeLessThanOrEqual(41);
    expect(bars.at(0)?.from).toBe(1);
    expect(bars.at(-1)?.to).toBe(100);
    expect(new Set(bars.map((bar) => Math.round(bar.height)))).toStrictEqual(new Set([100]));
  });

  it.each(["d20*10", "d6*10", "d100*10", "d20*1000000000"])(
    "keeps equal chances level in %s",
    (formula) => {
      const drawn = barsOf(oddsFor(formula), [20]).filter((bar) => bar.height > 0);
      expect(new Set(drawn.map((bar) => Math.round(bar.height)))).toStrictEqual(new Set([100]));
    },
  );

  it("leaves out totals too rare to draw, unless you rolled one", () => {
    expect(barsOf(oddsFor("8d6"), [28]).at(0)?.from).toBeGreaterThan(8);
    expect(barsOf(oddsFor("8d6"), [8]).at(0)).toMatchObject({ from: 8, part: "yours" });
  });

  it("keeps almost every result of a very wide roll", () => {
    const bars = barsOf(oddsFor("2d1000"), [1001]);
    expect(bars.at(0)?.from).toBeLessThan(60);
    expect(bars.at(-1)?.to).toBeGreaterThan(1940);
  });

  it("draws only the bars asked for", () => {
    const bars = barsOf(oddsFor("d4"), [1]);
    expect(barPath(bars, (bar) => bar.part === "yours")).toBe("M0 100V0h0.88V100z");
  });
});

describe("the words under an odds chart", () => {
  it("compares one roll with the rest", () => {
    expect(verdictOf(oddsFor("d20+5"), [14])).toBe("Average 15.5 · beats 40% of rolls");
    expect(verdictOf(oddsFor("d20+5"), [6])).toBe("Average 15.5 · the lowest possible");
    expect(verdictOf(oddsFor("8d6"), [48])).toBe("Average 28 · beats over 99% of rolls");
  });

  it("says exactly 1% and 99% when that's the chance", () => {
    expect(verdictOf(oddsFor("d100"), [100])).toBe("Average 50.5 · beats 99% of rolls");
    expect(chanceOfAtLeast(oddsFor("d100"), 100)).toBe("100 or more: 1%");
    expect(chanceOfAtLeast(oddsFor("2d10"), 20)).toBe("20 or more: 1%");
  });

  it("averages repeats of the same roll", () => {
    expect(verdictOf(oddsFor("4d6dl1"), [10, 13, 12])).toBe("Average 12.2 · yours averaged 11.7");
  });

  it("gives the chance of a total or better", () => {
    expect(chanceOfAtLeast(oddsFor("d20+5"), 15)).toBe("15 or more: 55%");
    expect(chanceOfAtLeast(oddsFor("8d6"), 48)).toBe("48 or more: under 1%");
  });
});

describe("which rolls share a chart", () => {
  it("puts repeats on one chart and names charts only when there are several", () => {
    expect(groupsOf(rollsOf("6x 4d6dl1"))?.map(({ name, totals }) => [name, totals])).toStrictEqual(
      [["", [6, 6, 6, 6, 6, 6]]],
    );
    const pairs = groupsOf(rollsOf("2x d20+5 # attack, d8"));
    expect(pairs?.map(({ name, totals }) => [name, totals])).toStrictEqual([
      ["attack", [7, 7]],
      ["d8", [2, 2]],
    ]);
  });

  it("names a critical hit's doubled damage apart from the rest", () => {
    const damage = rollsOf("d8+3");
    const critical = damage.map((one) => ({ ...one, doubled: true }));
    expect(groupsOf([...damage, ...critical])?.map(({ name }) => name)).toStrictEqual([
      "d8+3",
      "d8+3, critical hit",
    ]);
  });

  it("skips rolls with no dice, and gives up on more than three kinds", () => {
    expect(groupsOf(rollsOf("d6, 3"))).toHaveLength(1);
    expect(groupsOf(rollsOf("d4, d6, d8, d10"))).toBeUndefined();
  });
});
