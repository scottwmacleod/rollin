import { describe, expect, it } from "vitest";

import type { Draw, RollReport } from "./index";
import { roll, scriptedDice } from "./index";

const pf2e = { character: { name: "valeros", system: "pf2e" as const } };

function rolls(report: RollReport) {
  if (!("ok" in report)) throw new Error(`expected a roll, got ${JSON.stringify(report.error)}`);
  return report.ok.rolls;
}

const draws = (...pairs: [number, number][]): Draw[] =>
  pairs.map(([sides, face]) => ({ sides, face }));

describe("pathfinder 2e damage", () => {
  it("gives every damage roll its doubled total for a critical hit", () => {
    const [damage] = rolls(roll("2d6+4", scriptedDice(draws([6, 3], [6, 5])), pf2e));
    expect(damage).toMatchObject({ total: 12, critTotal: 24 });
    expect(damage?.doubled).toBeUndefined();
  });

  it("lets a natural 20 neither double the dice nor decide the crit", () => {
    const [attack, damage] = rolls(
      roll("d20+7, 1d8+4", scriptedDice(draws([20, 20], [8, 5])), pf2e),
    );
    expect(attack?.crit).toBeUndefined();
    expect(attack?.critTotal).toBeUndefined();
    expect(damage).toMatchObject({ total: 9, critTotal: 18 });
    expect(damage?.doubled).toBeUndefined();
  });

  it("gives checks, flat numbers and success counts no doubled total", () => {
    const report = roll(
      "d20+5, 7, 3d6>=5",
      scriptedDice(draws([20, 11], [6, 5], [6, 2], [6, 6])),
      pf2e,
    );
    expect(rolls(report).map((rolled) => rolled.critTotal)).toStrictEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("counts a roll marked dmg as damage, and one marked atk as not", () => {
    const [marked, attack] = rolls(
      roll("d20 dmg, 2d6 atk", scriptedDice(draws([20, 4], [6, 1], [6, 2])), pf2e),
    );
    expect(marked?.critTotal).toBe(8);
    expect(attack?.critTotal).toBeUndefined();
  });

  it("treats a roll marked crit as damage and doesn't double its dice", () => {
    const [marked] = rolls(roll("1d8+4 crit", scriptedDice(draws([8, 5])), pf2e));
    expect(marked).toMatchObject({ total: 9, critTotal: 18 });
    expect(marked?.doubled).toBeUndefined();
  });

  it("leaves damage alone under D&D 5e", () => {
    const report = roll("2d6+4", scriptedDice(draws([6, 3], [6, 5])), {
      character: { name: "aria", system: "dnd5e" },
    });
    expect(rolls(report)[0]?.critTotal).toBeUndefined();
  });

  it("leaves damage alone with no system", () => {
    const report = roll("2d6+4", scriptedDice(draws([6, 3], [6, 5])));
    expect(rolls(report)[0]?.critTotal).toBeUndefined();
  });
});
