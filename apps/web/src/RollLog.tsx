import {
  type KeyboardEvent,
  type ReactNode,
  memo,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";

import { BigRoll } from "./BigRoll";
import { EmptyLog } from "./EmptyLog";
import { EntryRow } from "./EntryRow";
import { MoreIcon } from "./MoreIcon";
import type { Entry } from "./Result";
import {
  Button,
  buttonVariants,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Tree,
  TreeItem,
  TreeItemLabel,
} from "./ui";
import { canDrawWhenIdle, useFeedRows } from "./useNewestFirst";
import type { Rolled } from "./usePickedRoll";
import { entryValue, usePickedRoll } from "./usePickedRoll";
import { useScrollEdges } from "./useScrollEdges";

const EntryItem = memo(EntryRow);

const NEAR_BOTTOM = 48;

function toBottom(el: HTMLElement | null) {
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
}

export function RollLog({
  entries,
  loaded,
  showExamples,
  treeRef,
  rolled,
  onEscape,
  onExample,
  onClear,
  confirm,
  compact,
}: {
  entries: Entry[];
  loaded: boolean;
  showExamples: boolean;
  treeRef: Ref<HTMLDivElement>;
  rolled: Rolled | null;
  onEscape: () => void;
  onExample: (formula: string) => void;
  onClear: () => void;
  confirm: ReactNode;
  compact: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const height = useRef(0);
  const [away, setAway] = useState(false);
  const count = entries.length;
  const started = count > 0;
  useScrollEdges(scroller, started);
  const [shown, addOlderFor] = useFeedRows(scroller, content, { entries, loaded });
  const newest = entries.at(-1);
  const { older, arriving, pick, unpick } = usePickedRoll(entries, rolled);
  const listed = older ? shown : shown.slice(0, -1);
  const returning = useRef(false);

  function pickUnlessSelecting(value: string) {
    if (document.getSelection()?.isCollapsed !== false) pick(value);
  }

  function focusOnReturn(el: HTMLDivElement | null) {
    if (el === null || !returning.current) return;
    returning.current = false;
    el.focus();
  }

  function jumpToNewest() {
    stuck.current = true;
    setAway(false);
    toBottom(scroller.current);
  }

  function onScroll() {
    const el = scroller.current;
    if (!el || (stuck.current && el.clientHeight !== height.current)) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM;
    stuck.current = near;
    setAway(!near);
  }

  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!started || !el || !inner) return;
    const follow = () => {
      height.current = el.clientHeight;
      if (stuck.current) toBottom(el);
    };
    const observer = new ResizeObserver(follow);
    observer.observe(el);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [started]);

  useEffect(() => {
    if (rolled === null) return;
    stuck.current = true;
    setAway(false);
    toBottom(scroller.current);
  }, [rolled]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      onEscape();
    }
  }

  return (
    <div className="roll-log" data-roll-area="">
      <div
        className={`roll-log-head min-h-9 items-center justify-between gap-space-2 border-b border-line px-space-2 pb-space-1 ${compact && !confirm ? "hidden" : "flex"}`}
      >
        {confirm ?? <h2 className="m-0 text-sm font-semibold text-ink">Earlier rolls</h2>}
        {!compact && count > 0 && !confirm && (
          <Menu onAction={(value) => value === "clear" && onClear()}>
            <MenuTrigger
              aria-label="Roll log menu"
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
            >
              <MoreIcon />
            </MenuTrigger>
            <MenuContent className="pop min-w-40 rounded-surface border border-line bg-ground p-space-1 text-sm text-ink">
              <MenuItem
                value="clear"
                className="flex min-h-9 max-md:min-h-11 cursor-default items-center rounded-control px-space-3 data-[highlighted]:bg-ink/5"
              >
                Clear roll log
              </MenuItem>
            </MenuContent>
          </Menu>
        )}
      </div>
      {newest === undefined ? (
        <div className={`roll-log-empty ${showExamples ? "" : "invisible"}`}>
          <EmptyLog onExample={onExample} />
        </div>
      ) : (
        <Tree
          ref={treeRef}
          aria-label="Roll log"
          aria-busy={shown.length < count}
          onKeyDownCapture={addOlderFor}
          value={older ? entryValue(older) : null}
          onAction={pickUnlessSelecting}
          onKeyDown={onKeyDown}
          className="roll-log-tree"
        >
          <div
            ref={scroller}
            onScroll={onScroll}
            data-roll-scroll=""
            className="roll-log-scroll scroll-fade flex min-h-0 flex-col overflow-y-auto"
          >
            <div
              ref={content}
              data-draw-when-idle={canDrawWhenIdle ? "" : undefined}
              className="mt-auto flex shrink-0 flex-col"
            >
              {listed.map((entry) => (
                <EntryItem key={entry.id} entry={entry} />
              ))}
            </div>
          </div>
          {!older && (
            <TreeItem ref={focusOnReturn} value={entryValue(newest)} className="roll-log-big">
              <TreeItemLabel className="contents">
                <BigRoll key={newest.id} entry={newest} fresh={arriving} />
              </TreeItemLabel>
            </TreeItem>
          )}
        </Tree>
      )}
      {older && (
        <section aria-label="Earlier roll" data-earlier-roll="" className="roll-log-big">
          <BigRoll key={older.id} entry={older} fresh={false} />
          <Button
            type="button"
            onClick={() => {
              returning.current = true;
              unpick();
              jumpToNewest();
            }}
            variant="outline"
            size="sm"
            className="roll-log-back bg-ground hover:bg-ground"
          >
            Back to latest
          </Button>
        </section>
      )}
      {away && !older && listed.length > 0 && (
        <div className="roll-log-jump pointer-events-none flex justify-center pb-space-3 max-[359px]:justify-start">
          <Button
            type="button"
            onClick={jumpToNewest}
            variant="outline"
            size="sm"
            className="pointer-events-auto bg-ground hover:bg-ink/5"
          >
            Jump to newest
          </Button>
        </div>
      )}
    </div>
  );
}
