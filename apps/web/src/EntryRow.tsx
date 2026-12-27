import type { ReactElement } from "react";

import type { Entry } from "./Result";
import { ErrorBody, RollLine } from "./Result";
import { TreeItem, TreeItemLabel } from "./ui";
import { entryValue } from "./usePickedRoll";

declare module "react" {
  interface CSSProperties {
    "--log-row-rolls"?: number;
  }
}

const RENDER_COUNT = "__rollinLogRenders";

function countLogRender() {
  if (import.meta.env.MODE === "e2e") {
    Reflect.set(globalThis, RENDER_COUNT, Number(Reflect.get(globalThis, RENDER_COUNT) ?? 0) + 1);
  }
}

export function EntryRow({ entry }: { entry: Entry }): ReactElement {
  countLogRender();
  const { report } = entry;
  const typed = "ok" in report && report.ok.rolls.length === 1 && report.ok.preset === null;
  return (
    <TreeItem value={entryValue(entry)} className="roll-log-item">
      <TreeItemLabel className="block px-space-2 py-space-1 outline-none">
        <span
          style={{ "--log-row-rolls": "ok" in report ? report.ok.rolls.length : 1 }}
          className="log-row block"
        >
          {"ok" in report && report.ok.preset !== null && (
            <span className="block text-sm font-semibold text-ink">{report.ok.preset[0]} </span>
          )}
          {"ok" in report ? (
            report.ok.rolls.map((roll, i) => (
              <RollLine key={i} roll={roll} typed={typed ? entry.input : null} />
            ))
          ) : (
            <>
              <span className="block font-mono text-sm text-ink-muted">{entry.input}</span>{" "}
              <ErrorBody error={report.error} />
            </>
          )}
        </span>
      </TreeItemLabel>
    </TreeItem>
  );
}
