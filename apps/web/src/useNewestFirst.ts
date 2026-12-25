import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";

import type { Entry } from "./Result";
import { afterPaint } from "./storage/safely";

const FIRST_LINES = 40;
const STEP_LINES = 3000;

function rowsBefore(entries: Entry[], end: number, lines: number): number {
  let taken = 0;
  let from = end;
  while (from > 0 && taken < lines) {
    from -= 1;
    const report = entries[from]?.report;
    taken += report && "ok" in report ? report.ok.rolls.length : 1;
  }
  return from;
}

function firstShown(entries: Entry[], oldest: number | null | undefined): number {
  if (oldest === undefined) return rowsBefore(entries, entries.length, FIRST_LINES);
  if (oldest === null) return 0;
  const from = entries.findIndex((entry) => entry.id === oldest);
  return Math.max(0, from);
}

export function useNewestFirst(
  entries: Entry[],
  { loaded, whole }: { loaded: boolean; whole: boolean },
): Entry[] {
  const [oldest, setOldest] = useState<number | null | undefined>();
  const from = whole || !loaded ? 0 : firstShown(entries, oldest);
  const settled = from === 0 ? null : entries[from]?.id;
  if (loaded && settled !== oldest) setOldest(settled);

  useEffect(() => {
    const addOlder = afterPaint(() => {
      const next = entries[rowsBefore(entries, from, STEP_LINES)]?.id;
      startTransition(() => {
        setOldest(next);
      });
    });
    if (from > 0) addOlder.soon();
    return addOlder.drop;
  }, [entries, from]);

  return useMemo(() => (from === 0 ? entries : entries.slice(from)), [entries, from]);
}

function heightBetween(row: Element, below: Element): number {
  return below.getBoundingClientRect().top - row.getBoundingClientRect().top;
}

function drawAbove(below: Element, height: number): void {
  let row = below.previousElementSibling;
  while (row) {
    row.querySelector(".log-row")?.toggleAttribute("data-drawn", true);
    row = heightBetween(row, below) < height ? row.previousElementSibling : null;
  }
}

export function useKeepPlace(
  scroller: RefObject<HTMLElement | null>,
  log: RefObject<HTMLElement | null>,
  shown: Entry[],
): void {
  const oldestRow = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    const row = shown.length > 0 ? log.current?.querySelector('[role="treeitem"]') : null;
    const before = oldestRow.current;
    oldestRow.current = row ?? null;
    if (!el || !row || before === null || before === row || !before.isConnected) return;
    if (el.scrollTop > 0 && CSS.supports("overflow-anchor", "auto")) return;
    drawAbove(before, 2 * el.clientHeight);
    el.scrollBy({ top: heightBetween(row, before), behavior: "instant" });
  }, [scroller, log, shown]);
}
