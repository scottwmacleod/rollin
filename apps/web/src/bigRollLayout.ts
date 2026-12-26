import type { Roll } from "@rollin/engine";

import type { Cell } from "./breakdown";
import { isMoment, naturalOf } from "./breakdown";
import { MAX_SHOWN_DICE } from "./marks";

const MOST_IN_ONE_MOOD = 3;
const MOST_COLUMNS = 3;
const MOST_THAT_FIT = 18;
const MOST_DICE_THAT_FIT = 300;
const MOST_DICE_AT_ONCE = 150;
const MANY_DICE_SCALE = 0.36;
const DIE_SCALES: [most: number, scale: number][] = [
  [2, 1],
  [5, 0.78],
  [10, 0.6],
  [20, 0.46],
];

const shownDice = (cell: Cell): number =>
  cell.type === "term" ? Math.min(cell.dice.length, MAX_SHOWN_DICE) : 0;

export function diceBefore(cells: Cell[], at: number): number {
  let count = 0;
  for (const cell of cells.slice(0, at)) count += shownDice(cell);
  return count;
}

export const areMany = (rolls: Cell[][]): boolean =>
  rolls.length > MOST_THAT_FIT ||
  rolls.reduce((dice, cells) => dice + diceBefore(cells, cells.length), 0) > MOST_DICE_THAT_FIT;

export function drawnFirst(rolls: Cell[][]): number {
  if (!areMany(rolls)) return rolls.length;
  let dice = 0;
  const after = rolls.slice(0, MOST_THAT_FIT).findIndex((cells) => {
    dice += diceBefore(cells, cells.length);
    return dice > MOST_DICE_AT_ONCE;
  });
  return after === -1 ? Math.min(rolls.length, MOST_THAT_FIT) : after + 1;
}

export function dieScale(rolls: Cell[][]): number {
  const most = Math.max(0, ...rolls.map((cells) => diceBefore(cells, cells.length)));
  return DIE_SCALES.find(([limit]) => most <= limit)?.[1] ?? MANY_DICE_SCALE;
}

export function columnsFor(rolls: Roll[]): number {
  const repeats = rolls.at(-1)?.iteration ?? 1;
  const each = rolls.length / repeats;
  if (repeats > 1 && each > 1 && each <= MOST_COLUMNS) return each;
  return Math.min(Math.max(rolls.length, 1), MOST_COLUMNS);
}

export function startsSet(rolls: Roll[], at: number): boolean {
  const each = rolls.length / (rolls.at(-1)?.iteration ?? 1);
  return each > 1 && at % each === 0;
}

export function moodOf(rolls: Roll[]): "hit" | "miss" | undefined {
  if (rolls.length > MOST_IN_ONE_MOOD) return undefined;
  if (rolls.some((roll) => isMoment(roll))) return "hit";
  const missed = rolls.some(
    (roll) => roll.crit === "miss" || (roll.crit === undefined && naturalOf(roll) === 1),
  );
  return missed ? "miss" : undefined;
}

export function badgesOf(roll: Roll): string[] {
  const natural = roll.crit === undefined ? naturalOf(roll) : null;
  return [
    ...(roll.crit === "hit" ? ["Critical hit"] : []),
    ...(roll.crit === "miss" ? ["Critical miss"] : []),
    ...(natural === null ? [] : [`Natural ${natural}`]),
    ...(roll.doubled === true ? ["Dice doubled"] : []),
  ];
}

export function joinSigns(cells: Cell[]): Cell[] {
  const out: Cell[] = [];
  for (const cell of cells) {
    const last = out.at(-1);
    if (cell.type === "text" && last?.type === "text") {
      out[out.length - 1] = { type: "text", text: `${last.text} ${cell.text}` };
    } else out.push(cell);
  }
  return out;
}
