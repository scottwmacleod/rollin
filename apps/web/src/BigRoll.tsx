import type { ReactElement } from "react";
import { useDeferredValue, useMemo, useRef } from "react";

import {
  areMany,
  columnsFor,
  dieScale,
  drawnFirst,
  joinSigns,
  moodOf,
  startsSet,
} from "./bigRollLayout";
import { BigRollLine } from "./BigRollLine";
import { breakdown } from "./breakdown";
import type { Entry } from "./Result";
import { ErrorBody } from "./Result";
import { useDrawRestWhenIdle } from "./useDrawWhenIdle";
import { useFitText } from "./useFitText";
import { useScrollEdges } from "./useScrollEdges";

declare module "react" {
  interface CSSProperties {
    "--die-order"?: number;
    "--die-scale"?: number;
    "--roll-columns"?: number;
  }
}

export function BigRoll({ entry, fresh }: { entry: Entry; fresh: boolean }): ReactElement {
  const box = useRef<HTMLSpanElement>(null);
  useFitText(box);
  useScrollEdges(box);
  const { report } = entry;
  const rolls = "ok" in report ? report.ok.rolls : [];
  const preset = "ok" in report ? report.ok.preset : null;
  const groups = useMemo(
    () => ("ok" in report ? report.ok.rolls.map((roll) => joinSigns(breakdown(roll))) : []),
    [report],
  );
  const drawn = useDeferredValue(rolls.length, drawnFirst(groups));
  useDrawRestWhenIdle(box, drawn);
  return (
    <span
      data-mood={moodOf(rolls)}
      data-rolls={Math.min(rolls.length, 4)}
      data-many={areMany(groups) ? "" : undefined}
      className="big-roll"
    >
      <span className={`big-roll-body ${fresh ? "roll-arrive" : ""}`}>
        <span className="big-roll-title">{preset?.[0] ?? entry.input}</span>{" "}
        <span ref={box} className="big-roll-scroll scroll-fade">
          {"ok" in report ? (
            <span
              className="big-roll-rolls"
              style={{ "--die-scale": dieScale(groups), "--roll-columns": columnsFor(rolls) }}
            >
              {rolls.slice(0, drawn).map((roll, i) => (
                <BigRollLine
                  key={i}
                  roll={roll}
                  cells={groups[i] ?? []}
                  startsSet={startsSet(rolls, i)}
                  named={rolls.length > 1 || preset !== null}
                />
              ))}
            </span>
          ) : (
            <ErrorBody error={report.error} />
          )}
        </span>
      </span>
    </span>
  );
}
