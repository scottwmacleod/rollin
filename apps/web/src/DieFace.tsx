import type { ReactElement } from "react";

import type { Shown } from "./breakdown";
import { Icon } from "./Icon";
import { MARKS, OUTCOME_MARK } from "./marks";

const SHAPES: Record<number, string> = {
  4: "M50 7 96 88H4Z",
  6: "M12 12H88V88H12Z",
  8: "M50 3 95 50 50 97 5 50Z",
  10: "M50 3 96 58 50 97 4 58Z",
  12: "M50 4 96 38 79 92H21L4 38Z",
  20: "M50 3 92 26V74L50 97 8 74V26Z",
  100: "M50 4A46 46 0 1 1 49.9 4Z",
};

export function DieFace({
  die,
  sides,
  order,
}: {
  die: Shown;
  sides: number;
  order: number;
}): ReactElement {
  const shape = SHAPES[sides];
  return (
    <span
      data-die=""
      data-sides={sides}
      data-mark={die.mark}
      data-outcome={die.outcome}
      style={{ "--die-order": order }}
      className={`die ${shape === undefined ? "die-plain" : ""} ${die.mark ? MARKS[die.mark] : ""}`}
    >
      {shape !== undefined && (
        <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          <path d={shape} />
          {die.mark === "exploded" && (
            <path
              className="die-inner"
              d={shape}
              transform="translate(50 50) scale(0.8) translate(-50 -50)"
            />
          )}
        </svg>
      )}
      <span className="die-value">{die.value} </span>
      {die.outcome && (
        <>
          <span className="die-outcome">
            <Icon size={12}>
              <path d={OUTCOME_MARK[die.outcome]} />
            </Icon>
          </span>
          <span className="said" data-said={die.outcome} />
        </>
      )}
    </span>
  );
}
