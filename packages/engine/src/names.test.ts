import { array, assert, constantFrom, property } from "fast-check";
import { describe, expect, it, vi } from "vitest";

import { FormulaFailure } from "./errors";
import { isNameShaped, validatePresetName } from "./names";
import { parse } from "./parser";
import { Source } from "./source";

const KEYWORDS = ["d", "dl", "dh", "kl", "kh", "r", "rr", "p", "f", "adv", "dis"];
const WORDS = [...KEYWORDS, "x", "atk", "dmg", "crit", "roll"];
const LETTERS = ["a", "k", "z", "D", "X", "R", "K", "\u212A", "\u0130", "é", "٣", "🎲"];
const NUMBERS = "0,1,2,3,4,5,6,7,8,9,20,00,1001,10001,9007199254740992".split(",");
const SIGNS = "-|_| |%|!|>|<|=|+|*|/|(|)|,|#|@|\n".split("|");
const PIECES = [...WORDS, ...LETTERS, ...NUMBERS, ...SIGNS];

function ruleFromTheParser(raw: string): string | null {
  const name = raw.toLowerCase();
  if (!isNameShaped(name)) return "shape";
  if (name === "roll") return "reserved_word";
  if (KEYWORDS.includes(name)) return "dice_keyword";
  try {
    parse(new Source(name));
    return "parses_as_formula";
  } catch (error) {
    if (!(error instanceof FormulaFailure)) throw error;
    return error.error.kind === "syntax" ? null : "looks_like_dice";
  }
}

function agrees(raw: string): boolean {
  const checked = validatePresetName(raw);
  const rule = "error" in checked ? checked.error.rule : null;
  const kept = "error" in checked ? checked.error.name === raw : checked.name === raw.toLowerCase();
  return kept && rule === ruleFromTheParser(raw);
}

describe("the name check", () => {
  it("agrees with the parser on every run of up to three pieces of grammar", () => {
    const pairs = PIECES.flatMap((a) => PIECES.map((b) => a + b));
    const triples = pairs.flatMap((pair) => PIECES.map((c) => pair + c));
    const runs = ["", ...PIECES, ...pairs, ...triples];
    expect(runs.filter((raw) => !agrees(raw))).toStrictEqual([]);
  });

  it("agrees with the parser on longer names of grammar words, digits and dashes", () => {
    const piece = constantFrom(...WORDS, "a", "D", "0", "1", "2", "6", "20", "1001", "-", "_");
    const start = constantFrom("d", "D", "");
    const rest = array(piece, { minLength: 1, maxLength: 8 });
    assert(
      property(start, rest, (first, more) => agrees(first + more.join(""))),
      { numRuns: 2000 },
    );
    expect(agrees("d20adv-2")).toBe(true);
  });

  it("accepts a name that can't start a dice group without parsing it", () => {
    const encode = vi.spyOn(TextEncoder.prototype, "encode");
    try {
      const names = ["attack", "dagger", "adv-20", "dl1", "x2d6", "d-6"];
      expect(names.map((name) => validatePresetName(name))).toStrictEqual(
        names.map((name) => ({ name })),
      );
      expect(encode).toHaveBeenCalledTimes(0);
      validatePresetName("d6");
      expect(encode).toHaveBeenCalledWith("d6");
    } finally {
      encode.mockRestore();
    }
  });
});
