import {
  type KeyboardEvent,
  type ReactNode,
  memo,
  type Ref,
  useEffect,
  useRef,
  useState,
} from "react";

import type { PresetPlace } from "./hints";
import { MoreIcon } from "./MoreIcon";
import { type Entry, ErrorBody, RollLine } from "./Result";
import { SmCredit } from "./SmCredit";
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
import { canDrawWhenIdle, useDrawWhenIdle } from "./useDrawWhenIdle";
import { useKeepPlace, useNewestFirst } from "./useNewestFirst";
import { useScrollEdges } from "./useScrollEdges";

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

function EntryRow({
  entry,
  fresh,
  presets,
}: {
  entry: Entry;
  fresh: boolean;
  presets: PresetPlace;
}) {
  countLogRender();
  const { report } = entry;
  return (
    <TreeItem value={`entry-${entry.id}`}>
      <TreeItemLabel className="block py-space-3 outline-none data-[highlighted]:outline-2 data-[highlighted]:outline-offset-2">
        <span
          style={{ "--log-row-rolls": "ok" in report ? report.ok.rolls.length : 1 }}
          className={`block ${fresh ? "roll-arrive -mx-space-2 rounded-control bg-signal-ink/10 px-space-2 py-space-1" : "log-row"}`}
        >
          {"ok" in report && report.ok.preset !== null ? (
            <span className="block text-sm text-ink-muted">
              {`${report.ok.preset[0]} · ${report.ok.preset[1]}`}
            </span>
          ) : (
            <span className="block font-mono text-sm text-ink-muted">{entry.input}</span>
          )}{" "}
          {"ok" in report ? (
            report.ok.rolls.map((roll, i) => (
              <span key={i} className="mt-space-1 flex">
                <RollLine roll={roll} showFormula={report.ok.rolls.length > 1} />
              </span>
            ))
          ) : (
            <ErrorBody error={report.error} presets={presets} />
          )}
        </span>
      </TreeItemLabel>
    </TreeItem>
  );
}

const EntryItem = memo(EntryRow);

const EXAMPLES = ["1d20+5", "4d6kh3", "1d20+5, 2d6+3"];

function emptyLog(onExample: (formula: string) => void) {
  return (
    <div className="flex flex-col gap-space-3 py-space-3 text-sm">
      <p className="m-0 text-ink-muted">Rolls will appear here.</p>
      <div className="flex flex-wrap items-center gap-space-2">
        <span className="text-ink">Try one:</span>
        {EXAMPLES.map((formula) => (
          <Button
            key={formula}
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Roll ${formula}`}
            className="font-mono"
            onClick={() => {
              onExample(formula);
            }}
          >
            {formula}
          </Button>
        ))}
      </div>
      <p className="m-0 max-w-120 text-ink-muted">
        2d6 rolls two six-sided dice, kh3 keeps the highest three, and a comma rolls more than one
        at once.
      </p>
      <p className="m-0">
        <SmCredit />
      </p>
    </div>
  );
}

const NEAR_BOTTOM = 48;

export interface Rolled {
  id: number | null;
  early: boolean;
}

function toBottom(el: HTMLElement | null) {
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
}

export function RollLog({
  entries,
  loaded,
  whole,
  onEnter,
  treeRef,
  rolled,
  onEscape,
  onExample,
  onClear,
  confirm,
  compact,
  presets,
}: {
  entries: Entry[];
  loaded: boolean;
  whole: boolean;
  onEnter: () => void;
  treeRef: Ref<HTMLDivElement>;
  rolled: Rolled | null;
  onEscape: () => void;
  onExample: (formula: string) => void;
  onClear: () => void;
  confirm: ReactNode;
  compact: boolean;
  presets: PresetPlace;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const [away, setAway] = useState(false);
  useScrollEdges(scroller);
  const shown = useNewestFirst(entries, { loaded, whole });
  useDrawWhenIdle(content, shown);
  const count = entries.length;
  const freshId = rolled?.early === !loaded ? rolled.id : null;
  useKeepPlace(scroller, content, shown);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM;
    stuck.current = near;
    setAway(!near);
  }

  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner) return;
    const follow = () => {
      if (stuck.current) toBottom(el);
    };
    const observer = new ResizeObserver(follow);
    observer.observe(el);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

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
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className={`min-h-9 max-w-160 items-center justify-between gap-space-2 border-b border-line px-space-1 pb-space-1 ${compact && !confirm ? "hidden" : "flex"}`}
      >
        {confirm ?? <h2 className="m-0 text-sm font-semibold text-ink">Roll log</h2>}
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
      <div
        ref={scroller}
        onScroll={onScroll}
        data-roll-scroll=""
        className="scroll-fade min-h-0 flex-1 overflow-y-auto"
      >
        <div
          ref={content}
          data-draw-when-idle={canDrawWhenIdle ? "" : undefined}
          className="px-space-1 pt-space-1"
        >
          {count === 0 ? (
            <div className={loaded ? "" : "invisible"}>{emptyLog(onExample)}</div>
          ) : (
            <Tree
              ref={treeRef}
              aria-label="Roll log"
              aria-busy={shown.length < count}
              onFocus={onEnter}
              onKeyDown={onKeyDown}
              className="flex max-w-160 flex-col divide-y divide-dashed divide-line"
            >
              {shown.map((entry) => (
                <EntryItem
                  key={entry.id}
                  entry={entry}
                  fresh={entry.id === freshId}
                  presets={presets}
                />
              ))}
            </Tree>
          )}
        </div>
      </div>
      {away && count > 0 && (
        <Button
          type="button"
          onClick={() => {
            stuck.current = true;
            setAway(false);
            toBottom(scroller.current);
          }}
          variant="outline"
          size="sm"
          className="absolute right-space-3 bottom-space-3 bg-ground hover:bg-ink/5"
        >
          Jump to newest
        </Button>
      )}
    </div>
  );
}
