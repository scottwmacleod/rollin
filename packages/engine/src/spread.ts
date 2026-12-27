export type Spread = Map<number, number>;

export const MOST_WORK = 1_000_000;
const WIDEST_BELL = 200_000;
const ENOUGH_FOR_A_BELL = 10;
const BELL_WIDTH = 6;

export function count(spread: Spread, total: number, chance: number): void {
  spread.set(total, (spread.get(total) ?? 0) + chance);
}

export function combined(
  a: Spread,
  b: Spread,
  merge: (left: number, right: number) => number,
): Spread | undefined {
  const spread: Spread = new Map();
  for (const [left, x] of a) {
    for (const [right, y] of b) {
      const total = merge(left, right);
      if (!Number.isFinite(total)) return undefined;
      count(spread, total, x * y);
    }
  }
  return spread;
}

export function averageRoll(spread: Spread): number {
  let sum = 0;
  for (const [total, chance] of spread) sum += total * chance;
  return sum;
}

export function chanceBelow(spread: Spread, limit: number): number {
  let sum = 0;
  for (const [total, chance] of spread) if (total < limit) sum += chance;
  return sum;
}

function bell(one: Spread, times: number): Spread | undefined {
  const middle = averageRoll(one);
  let variance = 0;
  for (const [total, chance] of one) variance += chance * (total - middle) ** 2;
  const centre = middle * times;
  const deviation = Math.sqrt(variance * times);
  if (deviation === 0) return new Map([[centre, 1]]);
  const reach = BELL_WIDTH * deviation;
  const from = Math.max(Math.min(...one.keys()) * times, Math.floor(centre - reach));
  const to = Math.min(Math.max(...one.keys()) * times, Math.ceil(centre + reach));
  if (to - from > WIDEST_BELL) return undefined;
  const spread: Spread = new Map();
  let sum = 0;
  for (let total = from; total <= to; total += 1) {
    const height = Math.exp(-(((total - centre) / deviation) ** 2) / 2);
    spread.set(total, height);
    sum += height;
  }
  for (const [total, height] of spread) spread.set(total, height / sum);
  return spread;
}

export function repeated(one: Spread, times: number): Spread | undefined {
  if ((one.size ** 2 * times * (times - 1)) / 2 > MOST_WORK) {
    return times < ENOUGH_FOR_A_BELL ? undefined : bell(one, times);
  }
  let sum: Spread | undefined = new Map([[0, 1]]);
  for (let i = 0; i < times && sum; i += 1) sum = combined(sum, one, (a, b) => a + b);
  return sum;
}
