import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";

import type { Entry } from "./Result";
import { afterPaint } from "./storage/safely";
import { useDrawWhenIdle } from "./useDrawWhenIdle";

export { canDrawWhenIdle } from "./useDrawWhenIdle";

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
  if (oldest === undefined) {
    return rowsBefore(entries, Math.max(0, entries.length - 1), FIRST_LINES);
  }
  if (oldest === null) return 0;
  const from = entries.findIndex((entry) => entry.id === oldest);
  return Math.max(0, from);
}

function goesPast(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key === "ArrowUp") {
    return event.target === event.currentTarget.querySelector('[role="treeitem"]');
  }
  return event.key === "Home" || (/^\S$/u.test(event.key) && !event.ctrlKey && !event.metaKey);
}

function useNewestFirst(
  entries: Entry[],
  loaded: boolean,
): [shown: Entry[], addOlderFor: (event: KeyboardEvent<HTMLElement>) => void] {
  const [oldest, setOldest] = useState<number | null | undefined>();
  const from = loaded ? firstShown(entries, oldest) : 0;
  const allShown = entries.length > 0 ? null : undefined;
  const settled = from === 0 ? allShown : entries[from]?.id;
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

  const shown = useMemo(() => (from === 0 ? entries : entries.slice(from)), [entries, from]);
  const addOlderFor = (event: KeyboardEvent<HTMLElement>) => {
    if (from > 0 && goesPast(event)) setOldest(null);
  };
  return [shown, addOlderFor];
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

function useKeepPlace(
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

export function useFeedRows(
  scroller: RefObject<HTMLElement | null>,
  log: RefObject<HTMLElement | null>,
  { entries, loaded }: { entries: Entry[]; loaded: boolean },
): ReturnType<typeof useNewestFirst> {
  const [shown, addOlderFor] = useNewestFirst(entries, loaded);
  useDrawWhenIdle(log, shown);
  useKeepPlace(scroller, log, shown);
  return [shown, addOlderFor];
}
