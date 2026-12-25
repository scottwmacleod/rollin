import type { Roll } from "@rollin/engine";
import type { ReactElement } from "react";

import { badgesOf } from "./bigRollLayout";

export function BigRollName({ roll, named }: { roll: Roll; named: boolean }): ReactElement | null {
  const badges = badgesOf(roll);
  if (!named && badges.length === 0) return null;
  const { label, iteration, formula } = roll;
  const repeat = iteration === undefined ? "" : `repeat ${iteration} `;
  return (
    <span className="big-roll-name">
      {named && label === undefined && repeat === "" && (
        <span className="truncate font-mono">{formula} </span>
      )}
      {named && label === undefined && repeat !== "" && (
        <span className="said" data-said={`${repeat}${formula}`} />
      )}
      {named && label !== undefined && (
        <>
          <span className="said" data-said={`${repeat}${formula} #`} />
          <span className="truncate">{label} </span>
        </>
      )}
      {badges.map((badge) => (
        <span key={badge} className="big-roll-badge">
          {badge}{" "}
        </span>
      ))}
    </span>
  );
}
