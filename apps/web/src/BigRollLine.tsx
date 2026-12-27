import type { Roll } from "@rollin/engine";
import type { ReactElement, ReactNode } from "react";

import { BigRollDice } from "./BigRollDice";
import { BigRollName } from "./BigRollName";
import type { Cell } from "./breakdown";
import { isMoment } from "./breakdown";

export function BigRollLine({
  roll,
  cells,
  named,
  startsSet,
  odds,
}: {
  roll: Roll;
  cells: Cell[];
  named: boolean;
  startsSet: boolean;
  odds: ReactNode;
}): ReactElement {
  return (
    <span
      data-crit={roll.crit}
      data-starts-set={startsSet ? "" : undefined}
      className="big-roll-one"
    >
      <BigRollName roll={roll} named={named} />
      <BigRollDice cells={cells} />{" "}
      <span className="big-roll-result">
        {roll.critTotal !== undefined && (
          <span data-crit-total="" className="big-roll-crit-total">
            crit <span className="font-mono font-semibold tabular-nums">{roll.critTotal}</span>{" "}
          </span>
        )}
        <span className="said" data-said="total" />
        <span
          data-total=""
          data-moment={isMoment(roll) ? "" : undefined}
          className="big-roll-total"
        >
          {roll.total}
        </span>
      </span>
      {odds}
    </span>
  );
}
