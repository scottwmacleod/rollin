import type { Odds, Roll } from "@rollin/engine";
import { averageRoll, chanceBelow, hasDice, oddsOf } from "@rollin/engine";

import type { Entry } from "./Result";

const MOST_BARS = 41;
const TOO_RARE_TO_DRAW = 0.0004;
const BAR_WIDTH = 0.88;
const SHORTEST_BAR = 4;
export const CHART_HEIGHT = 100;
const MOST_CHARTS = 3;

export interface Bar {
  from: number;
  to: number;
  height: number;
  part: "lower" | "yours" | "higher";
}

export interface OddsGroup {
  name: string;
  totals: number[];
  odds: Odds | undefined;
}

export function barsOf(odds: Odds, totals: number[]): Bar[] {
  let low = Math.min(...totals);
  let high = Math.max(...totals);
  const top = high;
  for (const [total, chance] of odds) {
    if (chance > TOO_RARE_TO_DRAW) {
      low = Math.min(low, total);
      high = Math.max(high, total);
    }
  }
  const step = Math.max(1, Math.ceil((high - low + 1) / MOST_BARS));
  const partOf = (from: number, to: number): Bar["part"] => {
    if (totals.some((total) => total >= from && total <= to)) return "yours";
    return totals.length === 1 && to < top ? "lower" : "higher";
  };
  const bars: Bar[] = [];
  let tallest = 0;
  for (let from = low; from <= high; from += step) {
    const to = Math.min(high, from + step - 1);
    let sum = 0;
    let possible = 0;
    for (let total = from; total <= to; total += 1) {
      const chance = odds.get(total) ?? 0;
      sum += chance;
      if (chance > 0) possible += 1;
    }
    const height = sum / Math.max(1, possible);
    tallest = Math.max(tallest, height);
    bars.push({ from, to, height, part: partOf(from, to) });
  }
  for (const bar of bars) {
    if (bar.height > 0) {
      bar.height = Math.max(SHORTEST_BAR, (bar.height / tallest) * CHART_HEIGHT);
    }
  }
  return bars;
}

export function barPath(bars: Bar[], drawn: (bar: Bar, at: number) => boolean): string {
  return bars
    .flatMap((bar, i) =>
      drawn(bar, i) && bar.height > 0
        ? [`M${i} ${CHART_HEIGHT}V${CHART_HEIGHT - bar.height}h${BAR_WIDTH}V${CHART_HEIGHT}z`]
        : [],
    )
    .join("");
}

function percent(chance: number): string {
  if (chance > 0 && chance < 0.01) return "under 1%";
  if (chance > 0.99 && chance < 1 - 1e-9) return "over 99%";
  return `${Math.round(chance * 100)}%`;
}

const oneDecimal = (value: number): number => Number(value.toFixed(1));

export const chanceOfAtLeast = (odds: Odds, total: number): string =>
  `${total} or more: ${percent(1 - chanceBelow(odds, total))}`;

export function verdictOf(odds: Odds, totals: number[]): string {
  const average = `Average ${oneDecimal(averageRoll(odds))}`;
  const [only = 0, ...others] = totals;
  if (others.length > 0) {
    let sum = 0;
    for (const total of totals) sum += total;
    return `${average} · yours averaged ${oneDecimal(sum / totals.length)}`;
  }
  const below = chanceBelow(odds, only);
  return below > 0
    ? `${average} · beats ${percent(below)} of rolls`
    : `${average} · the lowest possible`;
}

const sameDice = (a: Roll, b: Roll): boolean => a.formula === b.formula && a.doubled === b.doubled;

export function groupsOf(rolls: Roll[], values?: Entry["values"]): OddsGroup[] | undefined {
  const kinds: Roll[][] = [];
  for (const roll of rolls) {
    if (hasDice(roll)) {
      const kind = kinds.find(([first]) => first !== undefined && sameDice(first, roll));
      if (kind) kind.push(roll);
      else kinds.push([roll]);
    }
  }
  if (kinds.length > MOST_CHARTS) return undefined;
  return kinds.flatMap(([first, ...others]) =>
    first
      ? [
          {
            name: kinds.length > 1 ? (first.label ?? first.formula) : "",
            totals: [first, ...others].map((roll) => roll.total),
            odds: oddsOf(first, values),
          },
        ]
      : [],
  );
}
