import type { ReactElement, RefObject } from "react";
import { memo } from "react";

import { EntryRow } from "./EntryRow";
import type { Entry } from "./Result";
import { canDrawWhenIdle } from "./useNewestFirst";
import { useScrollEdges } from "./useScrollEdges";

const EntryItem = memo(EntryRow);

export function LogRows({
  scroller,
  content,
  listed,
  onScroll,
}: {
  scroller: RefObject<HTMLDivElement | null>;
  content: RefObject<HTMLDivElement | null>;
  listed: Entry[];
  onScroll: () => void;
}): ReactElement {
  useScrollEdges(scroller);
  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      data-roll-scroll=""
      className="roll-log-scroll scroll-fade flex min-h-0 flex-col overflow-y-auto"
    >
      <div
        ref={content}
        data-draw-when-idle={canDrawWhenIdle ? "" : undefined}
        className="mt-auto flex shrink-0 flex-col divide-y divide-dashed divide-line"
      >
        {listed.map((entry) => (
          <EntryItem key={entry.id} entry={entry} />
        ))}
      </div>
    </div>
  );
}
