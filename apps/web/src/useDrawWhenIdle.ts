import { useEffect } from "react";
import type { RefObject } from "react";

import type { Entry } from "./Result";

const STEP_LINES = 20;
const MOST_LINES = 1000;

function drawWhenIdle(rows: Element[]): () => void {
  let idle = 0;
  let drawn = 0;
  const step = () => {
    const enough = Math.min(drawn + STEP_LINES, MOST_LINES);
    while (drawn < enough) {
      const row = rows.pop();
      if (!row) return;
      drawn += row.childElementCount - 1;
      row.toggleAttribute("data-drawn", true);
    }
    if (drawn < MOST_LINES) idle = requestIdleCallback(step);
  };
  idle = requestIdleCallback(step);
  return () => {
    cancelIdleCallback(idle);
  };
}

export function useDrawWhenIdle(log: RefObject<HTMLElement | null>, entries: Entry[]): void {
  useEffect(() => {
    const canWait = entries.length > 0 && "requestIdleCallback" in globalThis;
    const rows = canWait ? log.current?.querySelectorAll(".log-row") : undefined;
    return drawWhenIdle([...(rows ?? [])]);
  }, [log, entries]);
}
