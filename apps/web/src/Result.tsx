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
  if (roll.critTotal !== undefined) parts.push(`critical hit ${roll.critTotal}`);
  const natural = roll.crit === undefined ? naturalOf(roll) : null;
  if (natural !== null) parts.push(`natural ${natural}`);
  return parts.join(", ");
}

export function CritMarks({ roll }: { roll: Roll }) {
  const natural = roll.crit === undefined ? naturalOf(roll) : null;
  if (roll.crit === undefined && !roll.doubled && natural === null) return null;
  return (
    <span className="flex flex-wrap items-center gap-2 text-xs font-semibold">
      {roll.crit === "hit" && (
        <span className="rounded-full border border-signal-ink px-1.5 py-0.5 text-signal-ink">
          Critical hit
        </span>
      )}
      {roll.crit === "miss" && (
        <span className="rounded-full border border-danger px-1.5 py-0.5 text-danger">
          Critical miss
        </span>
      )}
      {natural !== null && (
        <span
          className={`rounded-full border px-1.5 py-0.5 ${natural === 20 ? "border-signal-ink text-signal-ink" : "border-danger text-danger"}`}
        >
          Natural {natural}
        </span>
      )}
      {roll.doubled && (
        <span className="rounded-full border border-line-strong px-1.5 py-0.5 text-ink-body">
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
  return outcome === "success" ? "text-signal-ink" : outcome === "failure" ? "text-danger" : "";
}

const CRIT_PIECE: Record<string, string> = {
  hit: "piece-hit",
  miss: "piece-miss",
};

const MARKS: Record<Mark, string> = {
  dropped:
    "border-line-strong bg-surface-sunken text-ink-muted line-through opacity-60 after:sr-only after:content-['_dropped']",
  rerolled:
    "border-line-strong bg-surface-sunken text-ink-muted line-through opacity-60 after:sr-only after:content-['_rerolled']",
  exploded: "border-signal-ink bg-signal-tint after:sr-only after:content-['_exploded']",
};

const MAX_SHOWN_DICE = 30;

function DieChip({ die }: { die: Shown }) {
  return (
    <span
      data-die=""
      data-mark={die.mark}
      className={`rounded-full border px-1.5 py-0.5 ${
        die.mark
          ? MARKS[die.mark]
          : `border-line-strong bg-surface-sunken ${outcomeClass(die.outcome)}`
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
      className="flex flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-1"
    >
      {showFormula && (
        <span className="font-mono text-sm text-ink-body">
          {roll.iteration !== undefined && (
            <>
              <span className="mr-2 font-sans text-ink-muted">repeat {roll.iteration}</span>{" "}
            </>
          )}
          {roll.formula}
          {roll.label !== undefined && (
            <>
              {" "}
              <span className="ml-2 font-sans text-ink-muted"># {roll.label}</span>
            </>
          )}
        </span>
      )}
      <span className="flex min-w-result-cells grow basis-0 flex-wrap items-baseline gap-x-2 gap-y-1.5 font-mono text-sm text-ink">
        {cells.map((cell, i) =>
          cell.type === "text" ? (
            <span key={i}>{cell.text} </span>
          ) : (
            <span key={i} data-term="" className="flex flex-wrap items-baseline gap-1">
              <span className="text-ink-body">{cell.term} </span>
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
      <CritMarks roll={roll} />
      <span className="ml-auto flex min-w-28 shrink-0 items-center justify-end gap-2">
        <span className="text-xs text-ink-muted">total</span>{" "}
        <span
          data-total=""
          data-moment={isMoment(roll) ? "" : undefined}
          className={`sm-piece inline-flex h-12 min-w-12 items-center justify-center px-2 font-mono text-2xl font-semibold text-ink tabular-nums ${CRIT_PIECE[roll.crit ?? ""] ?? ""}`}
        >
          {roll.total}
        </span>
        {roll.critTotal !== undefined && (
          <span data-crit-total="" className="flex flex-col items-start leading-tight">
            <span className="text-xs text-ink-muted">crit </span>
            <span className="font-mono text-sm font-semibold text-signal-ink tabular-nums">
              {roll.critTotal}
            </span>
          </span>
        )}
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
    <span className="mt-2 block space-y-2">
      <span className="block text-sm text-danger">{errorText(error)}</span>
      {caret && (
        <span
          data-caret
          className="block overflow-x-auto whitespace-pre font-mono text-sm text-ink-body"
        >
          {caret[0]}
          {"\n"}
          <span className="text-danger">{caret[1]}</span>
        </span>
      )}
      {error.hints.map((hint) => (
        <span key={hintText(hint, presets)} className="block text-sm text-ink-body">
          {hintText(hint, presets)}
        </span>
      ))}
    </span>
  );
}
