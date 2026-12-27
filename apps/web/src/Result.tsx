import { type Roll, type RollReport, spanOf } from "@rollin/engine";

import { breakdown, isMoment, naturalOf, type Shown } from "./breakdown";
import { caretLines } from "./caret";
import { errorText } from "./errorText";
import { hintText } from "./hints";
import { Icon } from "./Icon";
import { MARKS, MAX_SHOWN_DICE, OUTCOME_MARK } from "./marks";

export interface Entry {
  id: number;
  input: string;
  report: RollReport;
  values?: Readonly<Record<string, number>>;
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

function CritMarks({ roll }: { roll: Roll }) {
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

function Outcome({ outcome }: { outcome?: "success" | "failure" }) {
  if (outcome === undefined) return null;
  return (
    <span>
      {" "}
      <Icon size={12}>
        <path d={OUTCOME_MARK[outcome]} />
      </Icon>
      <span className="said" data-said={outcome} />
    </span>
  );
}

function outcomeClass(outcome?: "success" | "failure"): string {
  return outcome === "success" ? "text-signal-ink" : outcome === "failure" ? "text-ink" : "";
}

const CRIT_PIECE: Record<string, string> = {
  hit: "piece-hit",
  miss: "piece-miss",
};

function DieChip({ die }: { die: Shown }) {
  return (
    <span
      data-die=""
      data-mark={die.mark}
      className={`rounded-full border px-space-2 py-px ${
        die.mark === "exploded" ? "border-signal-ink bg-signal-ink/10" : "border-line bg-ink/5"
      } ${die.mark ? MARKS[die.mark] : outcomeClass(die.outcome)}`}
    >
      {die.value}
      <Outcome outcome={die.outcome} />
    </span>
  );
}

export function RollLine({ roll, typed }: { roll: Roll; typed: string | null }) {
  const cells = breakdown(roll);
  const terms = cells.filter((cell) => cell.type === "term").length;
  return (
    <span data-crit={roll.crit} className="roll-line">
      <span className="roll-line-formula font-mono text-sm text-ink-muted">
        {typed === null && roll.iteration !== undefined && (
          <>
            <span className="mr-space-2 font-sans">repeat {roll.iteration}</span>{" "}
          </>
        )}
        {typed ?? roll.formula}
        {typed === null && roll.label !== undefined && (
          <>
            {" "}
            <span className="ml-space-2 font-sans"># {roll.label}</span>
          </>
        )}
      </span>{" "}
      <span className="flex flex-wrap items-baseline gap-x-space-2 gap-y-space-1 font-mono text-sm text-ink">
        {cells.map((cell, i) =>
          cell.type === "text" ? (
            <span key={i}>{cell.text} </span>
          ) : (
            <span key={i} data-term="" className="flex flex-wrap items-baseline gap-space-1">
              {terms > 1 ? (
                <span className="text-ink-muted">{cell.term} </span>
              ) : (
                <span className="said" data-said={cell.term} />
              )}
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
      </span>{" "}
      <span className="roll-line-total flex flex-wrap items-center justify-end gap-x-space-2 gap-y-space-1">
        <CritMarks roll={roll} />
        {roll.critTotal !== undefined && (
          <span data-crit-total="" className="flex items-baseline gap-space-1">
            <span className="text-xs text-ink-muted">crit </span>
            <span className="font-mono text-sm font-semibold text-signal-ink tabular-nums">
              {roll.critTotal}{" "}
            </span>
          </span>
        )}
        <span className="said" data-said="total" />
        <span
          data-total=""
          data-moment={isMoment(roll) ? "" : undefined}
          className={`sm-piece inline-flex h-8 min-w-10 items-center justify-center px-space-2 font-mono text-base font-semibold text-ink tabular-nums ${CRIT_PIECE[roll.crit ?? ""] ?? ""}`}
        >
          {roll.total}
        </span>
      </span>
    </span>
  );
}

export function ErrorBody({ error }: { error: Extract<RollReport, { error: unknown }>["error"] }) {
  const caret =
    error.kind === "formula" || error.kind === "undefined_variable"
      ? caretLines(error.source, spanOf(error.error))
      : null;
  return (
    <span className="mt-space-2 block">
      <span className="block text-sm text-signal-ink">{errorText(error)}</span>
      {caret && (
        <span
          data-caret
          className="mt-space-2 block overflow-x-auto whitespace-pre font-mono text-sm text-ink"
        >
          {caret[0]}
          {"\n"}
          <span className="text-signal-ink">{caret[1]}</span>
        </span>
      )}
      {error.hints.map((hint) => (
        <span key={hintText(hint)} className="mt-space-2 block text-sm text-ink">
          {hintText(hint)}
        </span>
      ))}
    </span>
  );
}
