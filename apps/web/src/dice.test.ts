import type { DieSource } from "@rollin/engine";
import { describe, expect, it, vi } from "vitest";

import { cryptoDice, pooledDice } from "./dice";

const RANGE = 2 ** 32;
const SIDES = [20, 6, 2, 3, 100, 7, 9999, 10, 10_000, 12, 8, 4];

type Fill = (words: Uint32Array<ArrayBuffer>) => void;

function supply(words: number[]): Fill {
  let at = 0;
  return (into) => {
    into.set(words.slice(at, at + into.length));
    at += into.length;
  };
}

function oneWordPerDraw(fill: Fill): DieSource {
  return (sides) => {
    const limit = RANGE - (RANGE % sides);
    const draw = new Uint32Array(1);
    let value: number;
    do {
      fill(draw);
      [value = 0] = draw;
    } while (value >= limit);
    return 1 + (value % sides);
  };
}

const list = (length: number, item: (at: number) => number) =>
  Array.from({ length }, (_, at) => item(at));

const faces = (dice: DieSource, count: number, sides: number) => list(count, () => dice(sides));

describe("dice drawn from a pool of random words", () => {
  it.each([
    ["all over the range", list(60_000, (at) => ((at + 1) * 2_654_435_761) % RANGE)],
    ["in and near the uneven tail", list(60_000, (at) => RANGE - 1 - ((at * 37) % 20_000))],
  ])("gives the faces that one word per draw gave, from words %s", (_, words) => {
    const pooled = pooledDice(supply(words));
    const single = oneWordPerDraw(supply(words));
    const rounds = list(2000, (at) => at);
    expect(rounds.flatMap(() => SIDES.map((sides) => pooled(sides)))).toStrictEqual(
      rounds.flatMap(() => SIDES.map((sides) => single(sides))),
    );
  });

  it.each([3, 6, 7, 20, 100, 999])("gives every face of a d%i an equal share", (sides) => {
    const block = 5 * sides;
    const limit = RANGE - (RANGE % sides);
    const words = [
      ...list(RANGE - limit, (at) => limit + at),
      ...list(block, (at) => limit - 1 - at),
      ...list(block, (at) => at),
    ];
    const drawn = faces(pooledDice(supply(words)), 2 * block, sides);
    const hits = list(sides, (at) => drawn.filter((face) => face === at + 1).length);
    expect(hits).toStrictEqual(list(sides, () => 10));
  });

  it("asks for new words after a fill fails, instead of reusing old ones", () => {
    const fill = vi
      .fn<Fill>()
      .mockImplementationOnce((words) => {
        words.fill(1);
      })
      .mockImplementationOnce(() => {
        throw new Error("no random words");
      })
      .mockImplementation((words) => {
        words.fill(2);
      });
    const dice = pooledDice(fill);
    expect(() => faces(dice, 10_000, 20)).toThrow("no random words");
    expect(dice(20)).toBe(3);
  });
});

describe("the app's dice", () => {
  it("draw 10,000 dice in few calls to the browser's random source", () => {
    const random = vi.spyOn(crypto, "getRandomValues");
    faces(cryptoDice, 10_000, 20);
    const calls = random.mock.calls.length;
    random.mockRestore();
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThan(200);
  });

  it.each([1, 2, 3, 4, 5, 6])("land on %i about a sixth of the time", (face) => {
    const hits = faces(cryptoDice, 60_000, 6).filter((drawn) => drawn === face).length;
    expect(Math.abs(hits - 10_000)).toBeLessThan(1000);
  });
});
