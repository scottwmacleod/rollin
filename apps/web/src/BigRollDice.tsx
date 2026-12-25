import type { ReactElement } from "react";

import { diceBefore } from "./bigRollLayout";
import type { Cell } from "./breakdown";
import { DieFace } from "./DieFace";
import { MAX_SHOWN_DICE } from "./marks";

export function BigRollDice({ cells }: { cells: Cell[] }): ReactElement | null {
  if (cells.length === 0) return null;
  return (
    <span className="big-roll-dice">
      {cells.map((cell, i) =>
        cell.type === "text" ? (
          <span key={i} className="big-roll-sign">
            {cell.text}{" "}
          </span>
        ) : (
          <span key={i} data-term="" className="contents">
            <span className="said" data-said={cell.term} />
            {cell.dice.slice(0, MAX_SHOWN_DICE).map((die, j) => (
              <DieFace key={j} die={die} sides={cell.sides} order={diceBefore(cells, i) + j} />
            ))}
            {cell.dice.length > MAX_SHOWN_DICE && (
              <span data-more="" className="big-roll-sign">
                +{cell.dice.length - MAX_SHOWN_DICE} more
              </span>
            )}
          </span>
        ),
      )}
    </span>
  );
}
