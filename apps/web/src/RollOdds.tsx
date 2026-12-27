import type { Roll } from "@rollin/engine";
import type { ReactElement } from "react";
import { useMemo } from "react";

import { groupsOf } from "./oddsBars";
import { OddsChart } from "./OddsChart";

export function RollOdds({ rolls, at }: { rolls: Roll[]; at?: number }): ReactElement {
  const groups = useMemo(
    () => groupsOf(at === undefined ? rolls : rolls.slice(at, at + 1)),
    [rolls, at],
  );
  return (
    <>
      {groups.map(({ name, odds, totals }) => (
        <span key={name} data-odds="" className="odds">
          {name !== "" && <span className="odds-name">{name} </span>}
          <OddsChart odds={odds} totals={totals} />
        </span>
      ))}
    </>
  );
}
