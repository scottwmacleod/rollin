export interface Spread {
  lowest: number;
  chances: number[];
}

export type Tally = Map<number, number>;

export const MOST_WORK = 3_000_000;
const WIDEST = 200_000;
const ENOUGH_FOR_A_BELL = 30;
const BELL_WIDTH = 6;

export const always = (value: number): Spread => ({ lowest: value, chances: [1] });

export function count(tally: Tally, value: number, chance: number): void {
  tally.set(value, (tally.get(value) ?? 0) + chance);
}

export function spreadOf(tally: Tally): Spread | undefined {
  let lowest = Number.POSITIVE_INFINITY;
  let highest = Number.NEGATIVE_INFINITY;
  for (const value of tally.keys()) {
    lowest = Math.min(lowest, value);
    highest = Math.max(highest, value);
  }
  if (!(highest - lowest < WIDEST)) return undefined;
  const chances = Array.from({ length: highest - lowest + 1 }, () => 0);
  for (const [value, chance] of tally) chances[value - lowest] = chance;
  return { lowest, chances };
}

export const negated = ({ lowest, chances }: Spread): Spread => ({
  lowest: 0 - (lowest + chances.length - 1),
  chances: chances.map((_, i) => chances[chances.length - 1 - i] ?? 0),
});

export function added(a: Spread, b: Spread): Spread | undefined {
  if (a.chances.length * b.chances.length > MOST_WORK) return undefined;
  const chances = Array.from({ length: a.chances.length + b.chances.length - 1 }, () => 0);
  for (const [i, x] of a.chances.entries()) {
    if (x > 0) {
      for (const [j, y] of b.chances.entries()) chances[i + j] = (chances[i + j] ?? 0) + x * y;
    }
  }
  return { lowest: a.lowest + b.lowest, chances };
}

export function combined(
  a: Spread,
  b: Spread,
  merge: (left: number, right: number) => number | undefined,
): Spread | undefined {
  if (a.chances.length * b.chances.length > MOST_WORK) return undefined;
  const tally: Tally = new Map();
  for (const [i, x] of a.chances.entries()) {
    for (const [j, y] of b.chances.entries()) {
      if (x > 0 && y > 0) {
        const value = merge(a.lowest + i, b.lowest + j);
        if (value === undefined) return undefined;
        count(tally, value, x * y);
      }
    }
  }
  return spreadOf(tally);
}

export function averageOf({ lowest, chances }: Spread): number {
  let sum = 0;
  for (const [i, chance] of chances.entries()) sum += chance * i;
  return lowest + sum;
}

function bell(one: Spread, times: number): Spread | undefined {
  const middle = averageOf(one);
  let variance = 0;
  for (const [i, chance] of one.chances.entries()) {
    variance += chance * (one.lowest + i - middle) ** 2;
  }
  const centre = middle * times;
  const deviation = Math.sqrt(variance * times);
  const highest = one.lowest + one.chances.length - 1;
  const from = Math.max(one.lowest * times, Math.floor(centre - BELL_WIDTH * deviation));
  const to = Math.min(highest * times, Math.ceil(centre + BELL_WIDTH * deviation));
  if (to - from >= WIDEST) return undefined;
  const heights = Array.from({ length: to - from + 1 }, (_, i) =>
    Math.exp(-(((from + i - centre) / deviation) ** 2) / 2),
  );
  let sum = 0;
  for (const height of heights) sum += height;
  return { lowest: from, chances: heights.map((height) => height / sum) };
}

export function repeated(one: Spread, times: number): Spread | undefined {
  if ((one.chances.length * times) ** 2 / 2 > MOST_WORK) {
    return times >= ENOUGH_FOR_A_BELL ? bell(one, times) : undefined;
  }
  let sum: Spread | undefined = always(0);
  for (let i = 0; i < times && sum; i += 1) sum = added(sum, one);
  return sum;
}
