import { type Roll, type RollReport, spanOf } from "@rollin/engine";

import { breakdown, type Mark, naturalOf, type Shown } from "./breakdown";
import { caretLines } from "./caret";
import { errorText } from "./errorText";
import type { PresetPlace } from "./hints";
import { hintText } from "./hints";

export interface Entry {
  id: number;
  input: string;
  report: RollReport;
}

export function spoken(roll: Roll): string {
  const parts = [`total ${roll.total}`];
  if (roll.crit === "hit") parts.push("critical hit");
  if (roll.crit === "miss") parts.push("critical miss");
  if (roll.doubled) parts.push("damage dice doubled");
  if (roll.critTotal !== undefined) parts.push(`crit ${roll.critTotal}`);
  const natural = roll.crit === undefined ? naturalOf(roll) : null;
  if (natural !== null) parts.push(`natural ${natural}`);
  return parts.join(", ");
}

export function CritMarks({ roll }: { roll: Roll }) {
  const natural = roll.crit === undefined ? naturalOf(roll) : null;
  if (roll.crit === undefined && !roll.doubled && natural === null) return null;
  return (
    <span className="flex flex-wrap items-center gap-space-2 text-xs font-semibold">
      {roll.crit === "hit" && (
        <span className="rounded-full border border-signal-ink bg-signal-ink text-ground px-space-2 py-px">
          Critical hit
        </span>
      )}
      {roll.crit === "miss" && (
        <span className="rounded-full border border-signal-ink text-signal-ink px-space-2 py-px">
          Critical miss
        </span>
      )}
      {natural !== null && (
        <span
          className={`rounded-full border px-space-2 py-px ${natural === 20 ? "border-signal-ink bg-signal-ink text-ground" : "border-signal-ink text-signal-ink"}`}
        >
          Natural {natural}
        </span>
      )}
      {roll.doubled && (
        <span className="rounded-full border border-line px-space-2 py-px text-ink">
          Dice doubled
        </span>
      )}{" "}
    </span>
  );
}

export function Outcome({ outcome }: { outcome?: "success" | "failure" }) {
  if (outcome === "success") {
    return (
      <span>
        {" "}
        <svg
          viewBox="0 0 16 16"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          className="inline-block shrink-0 align-middle"
        >
          <path d="M3 8.5 6.5 12 13 4.5" />
        </svg>{" "}
        success
      </span>
    );
  }
  if (outcome === "failure") {
    return (
      <span>
        {" "}
        <svg
          viewBox="0 0 16 16"
          width="12"
          height="12"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
          className="inline-block shrink-0 align-middle"
        >
          <path d="M4 4 12 12M12 4 4 12" />
        </svg>{" "}
        failure
      </span>
    );
  }
  return null;
}

export function outcomeClass(outcome?: "success" | "failure"): string {
  return outcome === "success" ? "text-signal-ink" : outcome === "failure" ? "text-ink" : "";
}

const CRIT_PIECE: Record<string, string> = {
  hit: "piece-hit",
  miss: "piece-miss",
};

const MARKS: Record<Mark, string> = {
  dropped:
    "border-line bg-ink/5 text-ink-muted line-through opacity-60 after:sr-only after:content-['_dropped']",
  rerolled:
    "border-line bg-ink/5 text-ink-muted line-through opacity-60 after:sr-only after:content-['_rerolled']",
  exploded: "border-signal-ink bg-signal-ink/10 after:sr-only after:content-['_exploded']",
};

const MAX_SHOWN_DICE = 30;

function DieChip({ die }: { die: Shown }) {
  return (
    <span
      data-die=""
      data-mark={die.mark}
      className={`rounded-full border px-space-2 py-px ${
        die.mark ? MARKS[die.mark] : `border-line bg-ink/5 ${outcomeClass(die.outcome)}`
      }`}
    >
      {die.value}
      <Outcome outcome={die.outcome} />
    </span>
  );
}

function isMoment(roll: Roll): boolean {
  return roll.crit === "hit" || (roll.crit === undefined && naturalOf(roll) === 20);
}

export function RollLine({ roll, showFormula }: { roll: Roll; showFormula: boolean }) {
  const cells = breakdown(roll);
  return (
    <span
      data-crit={roll.crit}
      className="flex flex-1 flex-wrap items-center justify-between gap-x-space-5 gap-y-space-1"
    >
      {showFormula && (
        <span className="font-mono text-sm text-ink">
          {roll.iteration !== undefined && (
            <>
              <span className="mr-space-2 font-sans text-ink-muted">
                repeat {roll.iteration}
              </span>{" "}
            </>
          )}
          {roll.formula}
          {roll.label !== undefined && (
            <>
              {" "}
              <span className="ml-space-2 font-sans text-ink-muted"># {roll.label}</span>
            </>
          )}
        </span>
      )}
      <span className="flex min-w-result-cells grow basis-0 flex-wrap items-baseline gap-x-space-2 gap-y-space-2 font-mono text-sm text-ink">
        {cells.map((cell, i) =>
          cell.type === "text" ? (
            <span key={i}>{cell.text} </span>
          ) : (
            <span key={i} data-term="" className="flex flex-wrap items-baseline gap-space-1">
              <span className="text-ink">{cell.term} </span>
              {cell.dice.slice(0, MAX_SHOWN_DICE).map((die, j) => (
                <span key={j}>
                  <DieChip die={die} />{" "}
                </span>
              ))}
              {cell.dice.length > MAX_SHOWN_DICE && (
                <span data-more="" className="text-ink-muted">
                  +{cell.dice.length - MAX_SHOWN_DICE} more
                </span>
              )}
            </span>
          ),
        )}
      </span>
      <span className="ml-auto flex min-w-28 flex-wrap items-center justify-end gap-x-space-3 gap-y-space-1">
        <CritMarks roll={roll} />
        {roll.critTotal !== undefined && (
          <span data-crit-total="" className="flex items-baseline gap-space-1">
            <span className="text-xs text-ink-muted">crit </span>
            <span className="font-mono text-sm font-semibold text-signal-ink tabular-nums">
              {roll.critTotal}
            </span>
          </span>
        )}
        <span className="text-xs text-ink-muted">total</span>{" "}
        <span
          data-total=""
          data-moment={isMoment(roll) ? "" : undefined}
          className={`sm-piece inline-flex h-12 min-w-12 items-center justify-center px-space-2 font-mono text-2xl font-semibold text-ink tabular-nums ${CRIT_PIECE[roll.crit ?? ""] ?? ""}`}
        >
          {roll.total}
        </span>
      </span>
    </span>
  );
}

export function ErrorBody({
  error,
  presets,
}: {
  error: Extract<RollReport, { error: unknown }>["error"];
  presets: PresetPlace;
}) {
  const caret =
    error.kind === "formula" || error.kind === "undefined_variable"
      ? caretLines(error.source, spanOf(error.error))
      : null;
  return (
    <span className="mt-space-2 block space-y-space-2">
      <span className="block text-sm text-signal-ink">{errorText(error)}</span>
      {caret && (
        <span
          data-caret
          className="block overflow-x-auto whitespace-pre font-mono text-sm text-ink"
        >
          {caret[0]}
          {"\n"}
          <span className="text-signal-ink">{caret[1]}</span>
        </span>
      )}
      {error.hints.map((hint) => (
        <span key={hintText(hint, presets)} className="block text-sm text-ink">
          {hintText(hint, presets)}
        </span>
      ))}
    </span>
  );
}
