import type { Odds, Roll } from "@rollin/engine";
import { averageRoll, chanceBelow, hasDice, oddsOf } from "@rollin/engine";

import type { Entry } from "./Result";

const MOST_BARS = 41;
const LEFT_OFF_EACH_END = 0.0005;
const BAR_WIDTH = 0.88;
const SHORTEST_BAR = 4;
export const CHART_HEIGHT = 100;
const MOST_CHARTS = 3;
const ROUNDING = 1e-9;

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

function likelyRange(odds: Odds): [low: number, high: number] {
  const totals = Float64Array.from(odds.keys());
  totals.sort();
  const firstLikely = (from: number, by: number): number => {
    let at = from;
    let passed = 0;
    while (at + by in totals) {
      passed += odds.get(totals[at] ?? 0) ?? 0;
      if (passed > LEFT_OFF_EACH_END) break;
      at += by;
    }
    return totals[at] ?? 0;
  };
  return [firstLikely(0, 1), firstLikely(totals.length - 1, -1)];
}

export function barsOf(odds: Odds, totals: number[]): Bar[] {
  const range = likelyRange(odds);
  const top = Math.max(...totals);
  const low = Math.min(range[0], ...totals);
  const high = Math.max(range[1], ...totals);
  const step = Math.max(1, Math.ceil((high - low + 1) / MOST_BARS));
  const partOf = (from: number, to: number): Bar["part"] => {
    if (totals.some((total) => total >= from && total <= to)) return "yours";
    return totals.length === 1 && to < top ? "lower" : "higher";
  };
  const slots = Array.from({ length: Math.ceil((high - low + 1) / step) }, () => ({
    sum: 0,
    possible: 0,
  }));
  for (const [total, chance] of odds) {
    const slot = slots[Math.floor((total - low) / step)];
    if (slot && total <= high && chance > 0) {
      slot.sum += chance;
      slot.possible += 1;
    }
  }
  const averages = slots.map(({ sum, possible }) => sum / Math.max(1, possible));
  const tallest = Math.max(...averages);
  return averages.map((average, i) => {
    const from = low + i * step;
    const to = Math.min(high, from + step - 1);
    const height = average > 0 ? Math.max(SHORTEST_BAR, (average / tallest) * CHART_HEIGHT) : 0;
    return { from, to, height, part: partOf(from, to) };
  });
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
  if (chance > 0 && chance < 0.01 - ROUNDING) return "under 1%";
  if (chance > 0.99 + ROUNDING && chance < 1 - ROUNDING) return "over 99%";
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

const nameOf = ({ label, formula, doubled }: Roll): string =>
  `${label ?? formula}${doubled === true ? ", critical hit" : ""}`;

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
            name: kinds.length > 1 ? nameOf(first) : "",
            totals: [first, ...others].map((roll) => roll.total),
            odds: oddsOf(first, values),
          },
        ]
      : [],
  );
}
