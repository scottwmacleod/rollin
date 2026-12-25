import { describe, expect, test } from "vitest";

import { type DieSource, type RollReport, roll, scriptedDice } from "./index";

const always =
  (face: number): DieSource =>
  (sides) =>
    Math.min(face, sides);

const faces = (...values: number[]) =>
  scriptedDice(values.map((face) => ({ sides: face > 20 ? 100 : 6, face })));

function ok(report: RollReport) {
  if (!("ok" in report)) throw new Error(`expected a roll, got ${JSON.stringify(report.error)}`);
  return report.ok;
}

function failure(report: RollReport) {
  if (!("error" in report)) throw new Error("expected an error");
  const { error } = report;
  if (error.kind !== "formula") throw new Error(`expected a formula error, got ${error.kind}`);
  return error;
}

describe("a first roll", () => {
  test("the word roll is optional and case does not matter", () => {
    expect(ok(roll("roll 2D6 + 1", always(3))).rolls[0]?.total).toBe(7);
    expect(ok(roll("ROLL d20", always(3))).rolls[0]?.total).toBe(3);
  });

  test("an empty line or a bare roll is a usage error", () => {
    for (const line of ["", "   ", "roll"]) {
      expect(roll(line, always(1))).toMatchObject({ error: { kind: "usage" } });
    }
  });
});

describe("integer arithmetic", () => {
  test("division truncates toward zero and zero is never negative", () => {
    expect(ok(roll("-7/2", always(1))).rolls[0]?.total).toBe(-3);
    expect(ok(roll("7/-2", always(1))).rolls[0]?.total).toBe(-3);
    const zero = ok(roll("0*-5", always(1))).rolls[0]?.total;
    expect(Object.is(zero, 0)).toBe(true);
    expect(Object.is(ok(roll("-0", always(1))).rolls[0]?.total, 0)).toBe(true);
  });

  test("totals stay inside the safe integer range, else it is an overflow", () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(ok(roll(`${max}`, always(1))).rolls[0]?.total).toBe(max);
    expect(ok(roll(`${max}-1+1`, always(1))).rolls[0]?.total).toBe(max);
    expect(failure(roll(`${max}+1`, always(1))).error).toEqual({
      kind: "overflow",
      span: { start: 0, end: `${max}+1`.length },
    });
    expect(failure(roll("94906266*94906266", always(1))).error.kind).toBe("overflow");
    expect(failure(roll(`${max + 1}`, always(1))).error.kind).toBe("syntax");
  });

  test("division stays exact for large operands", () => {
    const max = Number.MAX_SAFE_INTEGER;
    expect(ok(roll(`${max}/${max - 1}`, always(1))).rolls[0]?.total).toBe(1);
    expect(ok(roll(`${max - 1}/${max}`, always(1))).rolls[0]?.total).toBe(0);
  });
});

describe("errors say what and where", () => {
  test("spans are UTF-8 byte offsets, as in the Rust engine", () => {
    const error = failure(roll("2d6 ✓", always(1)));
    expect(error.error).toMatchObject({ kind: "syntax", span: { start: 4, end: 7 } });
    const after = failure(roll("d6 # é, ✓", always(1)));
    expect(after.error).toMatchObject({ span: { start: 9, end: 12 } });
  });

  test("whitespace of any kind is collapsed into the reported source", () => {
    expect(failure(roll("2d6\t  xyz", always(1))).source).toBe("2d6 xyz");
  });
});

describe("hard limits fail loudly and promptly", () => {
  test("each cap is an error naming the cap, never a hang", () => {
    const cases: [string, string][] = [
      ["1001d6", "dice_per_term"],
      [`${"1000d6+".repeat(10)}1d6`, "dice_per_roll"],
      [`${"(".repeat(33)}d6${")".repeat(33)}`, "nesting_depth"],
      [`${"-".repeat(33)}1`, "nesting_depth"],
    ];
    for (const [line, cap] of cases) {
      const started = performance.now();
      expect(failure(roll(line, always(1))).error).toMatchObject({ kind: "limit_exceeded", cap });
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });

  test("the caps themselves are allowed", () => {
    expect(ok(roll("1000d6", always(1))).rolls[0]?.total).toBe(1000);
    expect(ok(roll(`${"1000d6+".repeat(9)}1000d6`, always(1))).rolls[0]?.total).toBe(10000);
    expect(ok(roll(`${"(".repeat(32)}d6${")".repeat(32)}`, always(1))).rolls[0]?.total).toBe(1);
  });

  test("a very long formula of plain numbers is quick", () => {
    const started = performance.now();
    const line = Array.from({ length: 50_000 }, () => "1").join("+");
    expect(ok(roll(line, always(1))).rolls[0]?.total).toBe(50_000);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe("the die source", () => {
  test("a face outside the die is a bug in the source, not a roll", () => {
    expect(() => roll("d6", () => 7)).toThrow(RangeError);
    expect(() => roll("d6", () => 0)).toThrow(RangeError);
    expect(() => roll("d6", () => 1.5)).toThrow(RangeError);
  });

  test("a script that does not match the roll says so", () => {
    expect(() => roll("d6", scriptedDice([]))).toThrow(/script is empty/);
    expect(() => roll("d6", scriptedDice([{ sides: 8, face: 1 }]))).toThrow(/d8/);
    expect(faces(1).remaining()).toBe(1);
  });
});

describe("exploding dice and rerolls", () => {
  const scripted = (sides: number, ...values: number[]) =>
    scriptedDice(values.map((face) => ({ sides, face })));

  test("a reroll replacement that explodes compound keeps both clauses", () => {
    const [result] = ok(roll("d6r1!!", scripted(6, 1, 6, 2))).rolls;
    expect(result?.expr).toMatchObject({
      dice: [
        { status: "rerolled" },
        { value: 8, parts: [6, 2], reason: { clause: "r1", from: 0, also: "!!" } },
      ],
    });
  });
});

describe("success counting", () => {
  test("a count cannot be an operand, with or without parentheses", () => {
    for (const line of ["d6>=3+1", "1+d6>=3", "-d6>=3", "(d6>=3)*2"]) {
      expect(failure(roll(line, always(6))).error.kind, line).toBe("count_in_arithmetic");
    }
  });

  test("a failure clause alone is a syntax error", () => {
    expect(failure(roll("4d6f1", always(6))).message).toBe(
      "a failure clause 'f' must follow a success clause, as in 6d10>=8f1",
    );
  });
});

describe("labels and repeats", () => {
  const d = (faces: number[]): DieSource => {
    let i = 0;
    return () => faces[i++] ?? 1;
  };
  test("a label trails its roll and a repeat numbers each pass", () => {
    const report = roll("2x d6 # hit, d4", d([3, 2, 5, 4]));
    if (!("ok" in report)) throw new Error("expected rolls");
    expect(report.ok.rolls.map((r) => [r.iteration, r.label, r.total])).toEqual([
      [1, "hit", 3],
      [1, undefined, 2],
      [2, "hit", 5],
      [2, undefined, 4],
    ]);
  });
  test("a label with no roll, or a mid-formula repeat, is a syntax error", () => {
    for (const line of ["# x", "d20, # x", "d6 + 2x d6"]) {
      const report = roll(line, d([]));
      expect("error" in report, line).toBe(true);
    }
  });
});

describe("variables", () => {
  const d20 = (face: number) => scriptedDice([{ sides: 20, face }]);

  test("with no character the variables are those of 'default'", () => {
    const report = roll("@str", d20(10));
    expect("error" in report && report.error.message).toBe(
      "undefined variable @str on character 'default'",
    );
  });
});

describe("limits while rolling", () => {
  test("explosions that take a roll past 10,000 dice stop it", () => {
    const formula = Array.from({ length: 10 }, () => "1000d2!").join("+");
    const everyDieExplodesOnce = Array.from({ length: 10_001 }, (_, i) => ({
      sides: 2,
      face: 2 - (i % 2),
    }));
    expect(failure(roll(formula, scriptedDice(everyDieExplodesOnce))).error).toMatchObject({
      kind: "limit_exceeded",
      cap: "dice_per_roll",
    });
  });
});
