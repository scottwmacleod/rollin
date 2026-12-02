import type { CharacterDialogMode } from "./CharacterDialog";
import type { PresetDialogMode } from "./PresetDialog";
import type { VariableDialogMode } from "./VariableDialog";

export type Overlay =
  | { type: "none" }
  | { type: "side" }
  | { type: "palette" }
  | { type: "settings" }
  | { type: "help" }
  | { type: "clear-log" }
  | { type: "preset"; mode: PresetDialogMode }
  | { type: "character"; mode: CharacterDialogMode }
  | { type: "variable"; mode: VariableDialogMode };

export interface Focusable {
  isConnected: boolean;
}

export interface Overlays<E extends Focusable> {
  open: Overlay;
  from: E | null;
}

export const NO_OVERLAY: Overlays<never> = { open: { type: "none" }, from: null };

export function opened<E extends Focusable>(
  state: Overlays<E>,
  next: Overlay,
  focused: E | null,
): Overlays<E> {
  const handedOn = state.open.type === "palette" || state.open.type === "side";
  return { open: next, from: handedOn ? state.from : focused };
}

export function closed<E extends Focusable>(
  state: Overlays<E>,
  which: Overlay["type"],
): Overlays<E> {
  if (state.open.type !== which) return state;
  return { open: { type: "none" }, from: state.from };
}

export function focusBack<E extends Focusable>(state: Overlays<E>, fallback: E | null): E | null {
  return state.from?.isConnected === true ? state.from : fallback;
}
