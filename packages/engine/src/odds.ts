import type { DiceTerm, Select } from "./ast";
import { fails, succeeds, test as meets } from "./ast";
import { FormulaFailure } from "./errors";
import { diceNodes } from "./nodes";
import { parse } from "./parser";
import { Source } from "./source";
import type { Spread } from "./spread";
import { combined, count, MOST_WORK, repeated } from "./spread";
import type { BinOp, Node, Roll } from "./types";

export type Odds = Spread;

type Values = Readonly<Record<string, number>>;

const TOO_RARE = 1e-9;

function facesOf({ sides, reroll }: DiceTerm): number[] {
  const each = 1 / sides;
  const again = Array.from({ length: sides }, (_, i) =>
    reroll ? meets(reroll.cmp, i + 1, reroll.value) : false,
  );
  const chance = again.filter(Boolean).length * each;
  if (reroll?.mode === "once") return again.map((hit) => (hit ? 0 : each) + chance * each);
  return again.map((hit) => (hit ? 0 : each / (1 - chance)));
}

const pointsFor = ({ success }: DiceTerm, face: number): number => {
  if (!success) return face;
  if (succeeds(success, face)) return 1;
  return fails(success, face) ? -1 : 0;
};

function rolledOut(term: DiceTerm, points: (face: number) => number): Spread | undefined {
  const { explode, sides } = term;
  const done: Spread = new Map();
  let rolling: Spread = new Map([[0, 1]]);
  let faces = facesOf(term);
  let shift = 0;
  let work = 0;
  let left = 1;
  while (left > TOO_RARE) {
    work += rolling.size * sides;
    if (work > MOST_WORK) return undefined;
    const next: Spread = new Map();
    left = 0;
    for (const [sum, reached] of rolling) {
      for (const [i, each] of faces.entries()) {
        const again = explode !== undefined && meets(explode.cmp, i + 1, explode.value);
        const chance = reached * each;
        if (again) left += chance;
        count(again ? next : done, sum + points(i + 1 - shift), chance);
      }
    }
    rolling = next;
    faces = faces.map(() => 1 / sides);
    shift = explode?.mode === "penetrate" ? 1 : 0;
  }
  return done;
}

function oneDie(term: DiceTerm): Spread | undefined {
  const points = (face: number): number => pointsFor(term, face);
  if (term.explode?.mode !== "compound") return rolledOut(term, points);
  const whole = rolledOut(term, (face) => face);
  if (!whole) return undefined;
  const spread: Spread = new Map();
  for (const [value, chance] of whole) count(spread, points(value), chance);
  return spread;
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
  byUsed: Spread[],
  used: number,
  { chance, dice, kept, points }: { chance: number; dice: number; kept: number; points: number },
): Spread {
  const sums: Spread = new Map();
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
  if (!die || (dice * die.size) ** 2 * kept > MOST_WORK * 30) return undefined;
  const order = select.kind === "keep_highest" || select.kind === "drop_lowest" ? -1 : 1;
  const values = [...die];
  values.sort(([a], [b]) => (a - b) * order);
  let byUsed: Spread[] = [new Map([[0, 1]])];
  for (const [value, chance] of values) {
    const points = pointsFor(term, value);
    const next: Spread[] = [];
    for (let used = 0; used <= dice; used += 1) {
      next.push(withFace(byUsed, used, { chance, dice, kept, points }));
    }
    byUsed = next;
  }
  return byUsed[dice];
}

function diceSpread(text: string, doubled: boolean, values: Values): Spread | undefined {
  const lookup = (name: string): number | undefined =>
    Object.hasOwn(values, name) && Number.isSafeInteger(values[name]) ? values[name] : undefined;
  const kind = parse(new Source(text), lookup).rolls[0]?.expr.kind;
  if (kind?.type !== "dice") return undefined;
  const term = kind.dice;
  const dice = doubled ? term.count * 2 : term.count;
  if (term.select) return keptDice(term, term.select, dice);
  const die = oneDie(term);
  return die && repeated(die, dice);
}

const JOINS: Record<BinOp, (a: number, b: number) => number> = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  "*": (a, b) => a * b,
  "/": (a, b) => Math.trunc(a / b),
};

interface Steps {
  spreadOf: (term: string) => Spread | undefined;
  join: (op: BinOp, a: Spread, b: Spread) => Spread | undefined;
}

function walk(node: Node, steps: Steps): Spread | undefined {
  switch (node.type) {
    case "number": {
      return new Map([[node.value, 1]]);
    }
    case "dice": {
      return steps.spreadOf(node.term);
    }
    case "neg": {
      const operand = walk(node.operand, steps);
      return operand && new Map([...operand].map(([total, chance]) => [-total, chance]));
    }
    case "group": {
      return walk(node.inner, steps);
    }
    case "chain": {
      break;
    }
  }
  let sum = walk(node.first, steps);
  for (const { op, node: next } of node.rest) {
    const operand = sum && walk(next, steps);
    sum = sum && operand && steps.join(op, sum, operand);
  }
  return sum;
}

export const hasDice = (roll: Roll): boolean => diceNodes(roll.expr).length > 0;

export function oddsOf(roll: Roll, values: Values = {}): Odds | undefined {
  let work = 0;
  try {
    return walk(roll.expr, {
      spreadOf: (term) => diceSpread(term, roll.doubled === true, values),
      join: (op, a, b) => {
        work += a.size * b.size;
        return work > MOST_WORK ? undefined : combined(a, b, JOINS[op]);
      },
    });
  } catch (error) {
    if (error instanceof FormulaFailure) return undefined;
    throw error;
  }
}
