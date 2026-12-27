import type { Odds } from "@rollin/engine";
import type { PointerEvent, ReactElement } from "react";
import { useMemo, useState } from "react";

import { barPath, barsOf, CHART_HEIGHT, chanceOfAtLeast, verdictOf } from "./oddsBars";

const PARTS = ["lower", "yours", "higher"] as const;

export function OddsChart({
  odds,
  totals,
}: {
  odds: Odds | undefined;
  totals: number[];
}): ReactElement {
  const [picked, setPicked] = useState<number | null>(null);
  const bars = useMemo(() => (odds ? barsOf(odds, totals) : []), [odds, totals]);
  if (!odds) return <span className="odds-words">No odds for this kind of roll</span>;
  const at = picked === null ? undefined : bars[picked];

  function barUnder(event: PointerEvent<SVGSVGElement>): number {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const across = Math.floor(((event.clientX - left) / width) * bars.length);
    return Math.max(0, Math.min(bars.length - 1, across));
  }

  return (
    <>
      <svg
        viewBox={`0 0 ${bars.length} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
        className="odds-bars"
        onPointerDown={(event) => {
          const next = barUnder(event);
          setPicked(event.pointerType === "mouse" || next !== picked ? next : null);
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "mouse") setPicked(barUnder(event));
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setPicked(null);
        }}
      >
        {PARTS.map((part) => (
          <path key={part} data-part={part} d={barPath(bars, (bar) => bar.part === part)} />
        ))}
        {at && <path data-part="picked" d={barPath(bars, (bar) => bar === at)} />}
      </svg>
      <span className="odds-words">
        <span>{bars[0]?.from}</span>
        <span className="said" data-said="to" />
        <span className="odds-highest">{bars.at(-1)?.to} </span>
        <span className="odds-verdict">
          {at ? chanceOfAtLeast(odds, at.from) : verdictOf(odds, totals)}{" "}
        </span>
      </span>
    </>
  );
}
