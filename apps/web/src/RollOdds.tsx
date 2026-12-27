import type { Roll } from "@rollin/engine";
import type { ReactElement } from "react";
import { useMemo } from "react";

import { groupsOf } from "./oddsBars";
import { OddsChart } from "./OddsChart";
import type { Entry } from "./Result";

export function RollOdds({
  rolls,
  at,
  values,
}: {
  rolls: Roll[];
  at?: number;
  values: Entry["values"];
}): ReactElement {
  const groups = useMemo(
    () => groupsOf(at === undefined ? rolls : rolls.slice(at, at + 1), values),
    [rolls, at, values],
  );
  if (!groups) {
    return (
      <span data-odds="" className="odds">
        <span className="odds-words">Too many different rolls to show odds</span>
      </span>
    );
  }
  return (
    <>
      {groups.map(({ name, odds, totals }, i) => (
        <span key={i} data-odds="" className="odds">
          {name !== "" && <span className="odds-name">{name} </span>}
          <OddsChart odds={odds} totals={totals} />
        </span>
      ))}
    </>
  );
}
