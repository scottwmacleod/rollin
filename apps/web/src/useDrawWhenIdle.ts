import { useEffect } from "react";
import type { RefObject } from "react";

import type { Entry } from "./Result";

export const canDrawWhenIdle = "requestIdleCallback" in globalThis;

const STEP_LINES = 20;
const MOST_LINES = 1000;

function newest(rows: Element[], lines: number): Element[] {
  let taken = 0;
  let from = rows.length;
  while (from > 0 && taken < lines) {
    from -= 1;
    taken += rows[from]?.childElementCount ?? 0;
  }
  return rows.slice(from);
}

function drawWhenIdle(rows: Element[]): () => void {
  let waiting = rows;
  let idle = 0;
  const step = () => {
    const next = newest(waiting, STEP_LINES);
    for (const row of next) row.toggleAttribute("data-drawn", true);
    waiting = waiting.slice(0, -next.length);
    if (waiting.length > 0) idle = requestIdleCallback(step);
  };
  if (waiting.length > 0) idle = requestIdleCallback(step);
  return () => {
    if (idle !== 0) cancelIdleCallback(idle);
  };
}

export function useDrawRestWhenIdle(list: RefObject<HTMLElement | null>, count: number): void {
  useEffect(() => {
    if (!list.current || !canDrawWhenIdle || count === 0) return drawWhenIdle([]);
    const rows = list.current.querySelectorAll("[data-many] .big-roll-one:not([data-drawn])");
    return drawWhenIdle(newest([...rows], MOST_LINES));
  }, [list, count]);
}

export function useDrawWhenIdle(log: RefObject<HTMLElement | null>, entries: Entry[]): void {
  useEffect(() => {
    if (!log.current || !canDrawWhenIdle || entries.length === 0) return drawWhenIdle([]);
    if (!log.current.querySelector(".log-row:not([data-drawn])")) return drawWhenIdle([]);
    const rows = newest([...log.current.querySelectorAll(".log-row")], MOST_LINES);
    return drawWhenIdle(rows.filter((row) => !row.matches("[data-drawn]")));
  }, [log, entries]);
}
