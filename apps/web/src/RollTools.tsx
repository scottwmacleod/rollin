import type { ReactElement, ReactNode } from "react";

import { moodOf } from "./bigRollLayout";
import { OddsButton } from "./OddsButton";
import type { Entry } from "./Result";

export interface OddsSwitch {
  odds: boolean;
  onOdds: () => void;
}

export function RollTools({
  entry,
  odds,
  onOdds,
  children,
}: OddsSwitch & { entry: Entry; children?: ReactNode }): ReactElement {
  const { report } = entry;
  return (
    <div className="roll-log-tools">
      {children}
      {"ok" in report && (
        <OddsButton on={odds} onHit={moodOf(report.ok.rolls) === "hit"} onToggle={onOdds} />
      )}
    </div>
  );
}
