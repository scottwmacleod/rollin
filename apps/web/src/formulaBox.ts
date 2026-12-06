import type { CompletionData } from "./completion";
import { accept, complete } from "./completion";
import type { HistoryNav } from "./history";
import { stepHistory } from "./history";

export interface FormulaBox {
  text: string;
  caret: number | null;
  nav: HistoryNav;
  fresh: boolean;
  focused: boolean;
  highlighted: number;
  armed: boolean;
  dismissed: boolean;
}

export const EMPTY_BOX: FormulaBox = {
  text: "",
  caret: null,
  nav: null,
  fresh: false,
  focused: false,
  highlighted: 0,
  armed: false,
  dismissed: false,
};

export interface BoxContext {
  past: string[];
  data: CompletionData;
}

export type BoxEvent =
  | { type: "type"; text: string; caret?: null }
  | { type: "caret"; at: number | null }
  | { type: "focus"; focused: boolean; caret: number | null }
  | { type: "key"; key: string; shift: boolean; modified: boolean; caret?: number | null }
  | { type: "pick"; candidate: string }
  | { type: "submit" };

export type BoxEffect =
  | { type: "caret"; at: number }
  | { type: "roll"; text: string; from: "input" | "history" }
  | { type: "log" }
  | null;

export interface BoxStep {
  box: FormulaBox;
  handled: boolean;
  effect: BoxEffect;
}

export interface Suggestions {
  open: boolean;
  candidates: string[];
  active: number;
}

function completionOf(box: FormulaBox, data: CompletionData) {
  return complete(box.text, box.caret ?? box.text.length, data);
}

export function suggestions(box: FormulaBox, data: CompletionData): Suggestions {
  const { candidates } = completionOf(box, data);
  return {
    open: box.focused && !box.dismissed && candidates.length > 0,
    candidates,
    active: Math.min(box.highlighted, Math.max(candidates.length - 1, 0)),
  };
}

function retyped(box: FormulaBox, text: string): FormulaBox {
  return { ...box, text, nav: null, fresh: false, highlighted: 0, armed: false, dismissed: false };
}

function step(box: FormulaBox, effect: BoxEffect = null, handled = false): BoxStep {
  return { box, handled, effect };
}

function pick(box: FormulaBox, candidate: string, data: CompletionData): BoxStep {
  const done = accept(box.text, box.caret ?? box.text.length, completionOf(box, data), candidate);
  return step(
    { ...retyped(box, done.line), caret: done.caret },
    { type: "caret", at: done.caret },
    true,
  );
}

function suggestionKey(
  box: FormulaBox,
  { key, shift }: Extract<BoxEvent, { type: "key" }>,
  data: CompletionData,
) {
  const shown = suggestions(box, data);
  if (!shown.open) return null;
  const count = shown.candidates.length;
  if (key === "ArrowDown" || key === "ArrowUp") {
    const highlighted = (shown.active + (key === "ArrowDown" ? 1 : count - 1)) % count;
    return step({ ...box, armed: true, highlighted }, null, true);
  }
  const chosen = shown.candidates[shown.active];
  if (chosen !== undefined && ((key === "Tab" && !shift) || (key === "Enter" && box.armed))) {
    return pick(box, chosen, data);
  }
  if (key === "Escape") return step({ ...box, dismissed: true }, null, true);
  return null;
}

const LINE_BREAK = /\r\n?|\n/u;

function onEdgeLine(box: FormulaBox, key: "ArrowUp" | "ArrowDown"): boolean {
  const caret = box.caret ?? box.text.length;
  return key === "ArrowUp"
    ? !LINE_BREAK.test(box.text.slice(0, caret))
    : !LINE_BREAK.test(box.text.slice(caret));
}

function historyKey(box: FormulaBox, key: string, past: string[]): BoxStep | null {
  if (key !== "ArrowUp" && key !== "ArrowDown") return null;
  if (!onEdgeLine(box, key)) return null;
  const moved = stepHistory(past, box.nav, key === "ArrowUp" ? "up" : "down", box.text);
  if (moved === null) return null;
  const at = moved.text.length;
  const next = { ...retyped(box, moved.text), caret: at, nav: moved.nav, dismissed: true };
  return step(next, { type: "caret", at }, true);
}

function joinLines(text: string): string {
  return text
    .split(LINE_BREAK)
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join(", ");
}

function submitStep(box: FormulaBox): BoxStep {
  const text = joinLines(box.text);
  const next = { ...box, nav: null };
  if (text === "") return step(next, null, true);
  const from = box.nav === null ? "input" : "history";
  return step({ ...next, fresh: true }, { type: "roll", text, from }, true);
}

function keyStep(box: FormulaBox, event: Extract<BoxEvent, { type: "key" }>, context: BoxContext) {
  const suggested = suggestionKey(box, event, context.data);
  if (suggested) return suggested;
  if (event.key === "Enter" && !event.shift) return submitStep(box);
  if (!event.shift && !event.modified) {
    const recalled = historyKey(box, event.key, context.past);
    if (recalled) return recalled;
  }
  if (event.key === "Escape") return step(box, { type: "log" });
  return step(box);
}

export function stepBox(box: FormulaBox, event: BoxEvent, context: BoxContext): BoxStep {
  if (event.type === "type") {
    const next = retyped(box, event.text);
    return step(event.caret === null ? { ...next, caret: null } : next);
  }
  if (event.type === "caret") return step({ ...box, caret: event.at });
  if (event.type === "focus") {
    return step({ ...box, focused: event.focused, caret: event.caret ?? box.caret });
  }
  if (event.type === "key") {
    return keyStep(
      event.caret === undefined ? box : { ...box, caret: event.caret },
      event,
      context,
    );
  }
  if (event.type === "pick") return pick(box, event.candidate, context.data);
  return submitStep(box);
}
