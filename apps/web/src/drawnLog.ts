import type { Entry } from "./Result";

const FIRST_LINES = 40;
const STEP_LINES = 30;
const UNASKED_LINES = 1000;

export function rowValue(entry: Entry): string {
  return `entry-${entry.id}`;
}

function linesOf({ report }: Entry): number {
  return "ok" in report ? Math.max(1, report.ok.rolls.length) : 1;
}

function reachBack(entries: Entry[], from: number, lines: number): number {
  let start = from;
  let drawn = 0;
  while (start > 0 && drawn < lines) {
    start -= 1;
    const entry = entries[start];
    if (entry) drawn += linesOf(entry);
  }
  return start;
}

export interface DrawnLog {
  entries: Entry[];
  from: number;
}

export function newestDrawn(entries: Entry[]): DrawnLog {
  return { entries, from: reachBack(entries, entries.length, FIRST_LINES) };
}

export function drawsUnasked({ entries, from }: DrawnLog): boolean {
  return from > reachBack(entries, entries.length, UNASKED_LINES);
}

export function olderDrawn({ entries, from }: DrawnLog): DrawnLog {
  return { entries, from: reachBack(entries, from, STEP_LINES) };
}

export function allDrawn({ entries }: DrawnLog): DrawnLog {
  return { entries, from: 0 };
}

export function drawnAfter(before: DrawnLog, entries: Entry[]): DrawnLog {
  const newest = newestDrawn(entries);
  const above = entries[newest.from - 1];
  if (above === undefined || !before.entries.includes(above)) return newest;
  const oldest = before.entries[before.from];
  return { entries, from: oldest === undefined ? 0 : Math.max(0, entries.indexOf(oldest)) };
}
