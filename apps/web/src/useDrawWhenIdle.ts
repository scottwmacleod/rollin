import { useEffect } from "react";
import type { RefObject } from "react";

import type { Entry } from "./Result";

export const canDrawWhenIdle = "requestIdleCallback" in globalThis;

const FIRST_LINES = 5;
const STEP_LINES = 20;
const STEP_MS = 30;
const MOST_LINES = 1000;
const SOON = { timeout: 1000 };
const QUIET_MS = 500;
const FEED_AT_WIDEST = 1204;
const INPUT = ["pointerdown", "pointerup", "touchmove", "wheel", "keydown", "scroll"];
const DARK = "(prefers-color-scheme: dark)";
const FAR_ROWS =
  '[data-draw-when-idle] [role="treeitem"]:not(:focus) .log-row { content-visibility: auto }';

function newest(rows: Element[], lines: number): Element[] {
  let taken = 0;
  let from = rows.length;
  while (from > 0 && taken < lines) {
    from -= 1;
    taken += rows[from]?.childElementCount ?? 0;
  }
  return rows.slice(from);
}

function draw(rows: Element[]): number {
  const start = performance.now();
  for (const row of rows) row.toggleAttribute("data-drawn", true);
  rows[0]?.getBoundingClientRect();
  return performance.now() - start;
}

const input = { last: Number.NEGATIVE_INFINITY };

function noteInput({ type, timeStamp }: Event): void {
  if (type !== "scroll" || timeStamp - input.last < QUIET_MS) input.last = timeStamp;
}

function drawWhenIdle(rows: Element[]): () => void {
  let waiting = rows;
  let lines = FIRST_LINES;
  let idle = 0;
  let pause: ReturnType<typeof setTimeout> | undefined;
  const step = () => {
    const quietIn = input.last + QUIET_MS - performance.now();
    if (quietIn > 0) {
      pause = setTimeout(() => {
        idle = requestIdleCallback(step, SOON);
      }, quietIn);
      return;
    }
    const next = newest(waiting, lines);
    lines = draw(next) > STEP_MS ? Math.max(1, lines * 0.7) : Math.min(STEP_LINES, lines * 1.4);
    waiting = waiting.slice(0, -next.length);
    if (waiting.length > 0) idle = requestIdleCallback(step, SOON);
  };
  if (waiting.length > 0) idle = requestIdleCallback(step, SOON);
  return () => {
    clearTimeout(pause);
    if (idle !== 0) cancelIdleCallback(idle);
  };
}

export function drawNewestRow(log: Element): void {
  const rows = [...log.querySelectorAll("[data-draw-when-idle] .log-row")];
  rows.at(-1)?.toggleAttribute("data-drawn", true);
}

export function useDrawRestWhenIdle(list: RefObject<HTMLElement | null>, count: number): void {
  useEffect(() => {
    if (!list.current || !canDrawWhenIdle || count === 0) return drawWhenIdle([]);
    const rows = list.current.querySelectorAll("[data-many] .big-roll-one:not([data-drawn])");
    return drawWhenIdle(newest([...rows], MOST_LINES));
  }, [list, count]);
}

function waitingRows(log: HTMLElement): Element[] {
  if (!log.querySelector(".log-row:not([data-drawn])")) return [];
  const rows = newest([...log.querySelectorAll(".log-row")], MOST_LINES);
  return rows.filter((row) => !row.matches("[data-drawn]"));
}

function otherThanNow(): string {
  const width =
    innerWidth >= FEED_AT_WIDEST
      ? `(width >= ${FEED_AT_WIDEST}px)`
      : `(width > ${innerWidth - 1}px) and (width < ${innerWidth + 1}px)`;
  const scheme = matchMedia(DARK).matches ? "dark" : "light";
  const other = `screen and (not (${width} and (prefers-color-scheme: ${scheme})))`;
  return matchMedia(other).matches ? "not all" : other;
}

const drawing = { stop: drawWhenIdle([]) };

function drawFeed(log: HTMLElement | null): () => void {
  drawing.stop();
  drawing.stop = drawWhenIdle(log && canDrawWhenIdle ? waitingRows(log) : []);
  return drawing.stop;
}

function letRowsGoOnChange(log: RefObject<HTMLElement | null>): () => void {
  const sheet = new CSSStyleSheet({ media: otherThanNow() });
  sheet.insertRule(`@supports (overflow-anchor: auto) { ${FAR_ROWS} }`);
  document.adoptedStyleSheets.push(sheet);
  const scheme = matchMedia(DARK);
  const settle = () => {
    const changed = matchMedia(sheet.media.mediaText).matches;
    const other = otherThanNow();
    const drawn = changed ? log.current?.querySelectorAll(".log-row[data-drawn]") : undefined;
    for (const row of drawn ?? []) row.toggleAttribute("data-drawn", false);
    sheet.media.mediaText = other;
    drawFeed(log.current);
  };
  let quiet: ReturnType<typeof setTimeout> | undefined;
  const wait = () => {
    clearTimeout(quiet);
    drawing.stop();
    quiet = setTimeout(settle, QUIET_MS);
  };
  const listening = new AbortController();
  const { signal } = listening;
  for (const type of INPUT) {
    document.addEventListener(type, noteInput, { capture: true, passive: true, signal });
  }
  addEventListener("resize", wait);
  scheme.addEventListener("change", wait);
  return () => {
    clearTimeout(quiet);
    drawing.stop();
    listening.abort();
    removeEventListener("resize", wait);
    scheme.removeEventListener("change", wait);
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet);
  };
}

export function useDrawWhenIdle(log: RefObject<HTMLElement | null>, entries: Entry[]): void {
  useEffect(() => drawFeed(entries.length > 0 ? log.current : null), [log, entries]);
  useEffect(() => (canDrawWhenIdle ? letRowsGoOnChange(log) : undefined), [log]);
}
