import type { DiceTerm, Select } from "./ast";
import { fails, succeeds, test as meets } from "./ast";
import { FormulaFailure } from "./errors";
import { diceNodes } from "./nodes";
import { parse } from "./parser";
import { Source } from "./source";
import type { Spread, Tally } from "./spread";
import {
  added,
  always,
  averageOf,
  combined,
  count,
  MOST_WORK,
  negated,
  repeated,
  spreadOf,
} from "./spread";
import type { BinOp, Node, Roll } from "./types";

export type Odds = Spread;

const TOO_RARE = 1e-9;

function facesOf({ sides, reroll }: DiceTerm): number[] {
  const each = 1 / sides;
  const faces = Array.from({ length: sides }, (_, i) => i + 1);
  if (!reroll) return faces.map(() => each);
  const again = faces.map((face) => meets(reroll.cmp, face, reroll.value));
  const chance = again.filter(Boolean).length * each;
  if (reroll.mode === "once") return again.map((hit) => (hit ? 0 : each) + chance * each);
  return again.map((hit) => (hit ? 0 : each / (1 - chance)));
}

const pointsFor = ({ success }: DiceTerm, face: number): number => {
  if (!success) return face;
  if (succeeds(success, face)) return 1;
  return fails(success, face) ? -1 : 0;
};

function explodingDie(term: DiceTerm, points: (face: number) => number): Tally | undefined {
  const { explode, sides } = term;
  const done: Tally = new Map();
  let rolling: Tally = new Map();
  if (!explode) return done;
  const shift = explode.mode === "penetrate" ? 1 : 0;
  for (const [i, chance] of facesOf(term).entries()) {
    const face = i + 1;
    count(meets(explode.cmp, face, explode.value) ? rolling : done, points(face), chance);
  }
  let work = 0;
  let left = 1;
  while (left > TOO_RARE) {
    work += rolling.size * sides;
    if (work > MOST_WORK) return undefined;
    const next: Tally = new Map();
    left = 0;
    for (const [sum, chance] of rolling) {
      for (let face = 1; face <= sides; face += 1) {
        const again = meets(explode.cmp, face, explode.value);
        if (again) left += chance / sides;
        count(again ? next : done, sum + points(face - shift), chance / sides);
      }
    }
    rolling = next;
  }
  return done;
}

function oneDie(term: DiceTerm): Spread | undefined {
  const points = (face: number): number => pointsFor(term, face);
  const tally: Tally = new Map();
  if (!term.explode) {
    for (const [i, chance] of facesOf(term).entries()) count(tally, points(i + 1), chance);
    return spreadOf(tally);
  }
  if (term.explode.mode !== "compound") {
    const exploded = explodingDie(term, points);
    return exploded && spreadOf(exploded);
  }
  const whole = explodingDie(term, (face) => face);
  if (!whole) return undefined;
  for (const [value, chance] of whole) count(tally, points(value), chance);
  return spreadOf(tally);
}

function keptOf({ kind, n }: Select, dice: number): number {
  const kept = kind === "keep_highest" || kind === "keep_lowest" ? n : dice - n;
  return Math.max(0, Math.min(dice, kept));
}

function waysToPick(from: number, picked: number): number {
  let ways = 1;
  for (let i = 1; i <= picked; i += 1) ways *= (from - picked + i) / i;
  return ways;
}

function withFace(
  byUsed: Tally[],
  used: number,
  { chance, dice, kept, points }: { chance: number; dice: number; kept: number; points: number },
): Tally {
  const sums: Tally = new Map();
  for (let more = 0; more <= used; more += 1) {
    const before = used - more;
    const ways = waysToPick(dice - before, more) * chance ** more;
    const counted = Math.min(kept, used) - Math.min(kept, before);
    for (const [sum, reached] of byUsed[before] ?? []) {
      count(sums, sum + counted * points, reached * ways);
    }
  }
  return sums;
}

function keptDice(term: DiceTerm, select: Select, dice: number): Spread | undefined {
  const { success: _, ...plain } = term;
  if (plain.explode && plain.explode.mode !== "compound") return undefined;
  const die = oneDie(plain);
  const kept = keptOf(select, dice);
  if (!die || (dice * die.chances.length) ** 2 * kept > MOST_WORK * 10) return undefined;
  const values = die.chances.map((chance, i) => ({ chance, value: die.lowest + i }));
  if (select.kind === "keep_highest" || select.kind === "drop_lowest") values.reverse();
  let byUsed: Tally[] = [new Map([[0, 1]])];
  for (const { chance, value } of values) {
    const points = pointsFor(term, value);
    const next: Tally[] = [];
    for (let used = 0; used <= dice; used += 1) {
      next.push(withFace(byUsed, used, { chance, dice, kept, points }));
    }
    byUsed = next;
  }
  return spreadOf(byUsed[dice] ?? new Map());
}

function diceSpread(text: string, doubled: boolean): Spread | undefined {
  const kind = parse(new Source(text)).rolls[0]?.expr.kind;
  if (kind?.type !== "dice") return undefined;
  const term = kind.dice;
  const dice = doubled ? term.count * 2 : term.count;
  if (term.select) return keptDice(term, term.select, dice);
  const die = oneDie(term);
  return die && repeated(die, dice);
}

function joined(op: BinOp, a: Spread, b: Spread): Spread | undefined {
  if (op === "+") return added(a, b);
  if (op === "-") return added(a, negated(b));
  if (op === "*") return combined(a, b, (x, y) => x * y);
  return combined(a, b, (x, y) => (y === 0 ? undefined : Math.trunc(x / y)));
}

function walk(node: Node, doubled: boolean): Spread | undefined {
  switch (node.type) {
    case "number": {
      return always(node.value);
    }
    case "dice": {
      return diceSpread(node.term, doubled);
    }
    case "neg": {
      const operand = walk(node.operand, doubled);
      return operand && negated(operand);
    }
    case "group": {
      return walk(node.inner, doubled);
    }
    case "chain": {
      break;
    }
  }
  let sum = walk(node.first, doubled);
  for (const { op, node: next } of node.rest) {
    const operand = sum && walk(next, doubled);
    sum = sum && operand && joined(op, sum, operand);
  }
  return sum;
}

export const hasDice = (roll: Roll): boolean => diceNodes(roll.expr).length > 0;

export function oddsOf(roll: Roll): Odds | undefined {
  try {
    return walk(roll.expr, roll.doubled === true);
  } catch (error) {
    if (error instanceof FormulaFailure) return undefined;
    throw error;
  }
}

export const averageRoll = (odds: Odds): number => averageOf(odds);

export function chanceBelow({ lowest, chances }: Odds, total: number): number {
  let sum = 0;
  for (const chance of chances.slice(0, Math.max(0, total - lowest))) sum += chance;
  return sum;
}
