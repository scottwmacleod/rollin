import type { ErrorReport } from "@rollin/engine";
import { roll } from "@rollin/engine";
import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";

import { captureRoll, type RollSource } from "./analytics";
import { downloadBackup } from "./backup";
import { CharacterDialog } from "./CharacterDialog";
import { CharacterPanel } from "./CharacterPanel";
import {
  activeCharacter,
  removeCharacter,
  removeVariable,
  characterTitle,
  saveCharacter,
  setVariable,
  sortedCharacters,
  switchCharacter,
} from "./characters";
import { CommandPalette } from "./CommandPalette";
import { dieSource } from "./dice";
import { errorText, namedFor } from "./errorText";
import type { BoxEvent, FormulaBox } from "./formulaBox";
import { EMPTY_BOX, stepBox, suggestions } from "./formulaBox";
import { CompletionList } from "./FormulaCompletion";
import { HelpDialog } from "./HelpDialog";
import { pastFormulas } from "./history";
import { Keypad } from "./Keypad";
import { trackModality } from "./modality";
import type { Overlay, Overlays } from "./overlay";
import { closed, focusBack, NO_OVERLAY, opened } from "./overlay";
import { type PaletteRow, paletteRows } from "./palette";
import { preloadPalette } from "./preloadPalette";
import { PresetChips } from "./PresetChips";
import { PresetDialog } from "./PresetDialog";
import {
  effectivePresets,
  type PresetRef,
  type PresetScope,
  presetRemoved,
  presetSaved,
} from "./presets";
import { PresetSidebar } from "./PresetSidebar";
import { useUpdate } from "./pwa";
import { ErrorBody, spoken } from "./Result";
import type { Rolled } from "./RollLog";
import { RollLog } from "./RollLog";
import { SettingsDialog } from "./SettingsDialog";
import { useSwipeClose } from "./swipeClose";
import {
  Button,
  buttonVariants,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldLabel,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Textarea,
} from "./ui";
import type { Undo } from "./undo";
import { changeUndoably, UNDO_WINDOW_MS } from "./undo";
import { SMALL, TOUCH, useMedia, WIDE } from "./useMedia";
import { useSavedData } from "./useSavedData";
import { useScrollEdges } from "./useScrollEdges";
import { VariableDialog } from "./VariableDialog";

export function App() {
  const [box, setBox] = useState<FormulaBox>(EMPTY_BOX);
  const latestBox = useRef<FormulaBox>(EMPTY_BOX);
  const formula = box.text;
  const [{ entries, kept, settings, backupDue, presets, roster }, saved] = useSavedData();
  const [announcement, setAnnouncement] = useState("");
  const [undo, setUndo] = useState<Undo | null>(null);
  const [overlays, setOverlays] = useState<Overlays<HTMLElement>>(NO_OVERLAY);
  const latestOverlays = useRef<Overlays<HTMLElement>>(NO_OVERLAY);
  const overlay = overlays.open;
  const [rolled, setRolled] = useState<Rolled | null>(null);
  const [failure, setFailure] = useState<{ report: ErrorReport; character: string | null } | null>(
    null,
  );
  const confirmYes = useRef<HTMLButtonElement>(null);
  const [focusTo, setFocusTo] = useState<{ target: HTMLElement | null } | null>(null);
  const [caretTo, setCaretTo] = useState<{ at: number } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const update = useUpdate();
  const wide = useMedia(WIDE);
  useScrollEdges(sidebar, wide);
  const touch = useMedia(TOUCH);
  const small = useMedia(SMALL);
  const keypadOn = settings.keypad === "on" || (settings.keypad === "auto" && touch);
  const acting = roster === null ? null : activeCharacter(roster);
  const shownFailure =
    failure !== null && (failure.character === null || failure.character === acting?.name)
      ? failure.report
      : null;
  const available = useMemo(
    () => (presets === null || acting === null ? null : effectivePresets(presets, acting.presets)),
    [presets, acting],
  );
  const rows = useMemo(
    () =>
      available === null || acting === null || roster === null
        ? []
        : paletteRows({
            presets: available,
            characters: sortedCharacters(roster),
            active: acting,
            hasLog: entries.length > 0,
          }),
    [available, acting, roster, entries.length],
  );
  const boxContext = useMemo(
    () => ({
      past: pastFormulas(entries.map((e) => e.input)),
      data: {
        presets: available?.map((p) => p.name) ?? [],
        variables: acting === null ? [] : Object.keys(acting.vars),
      },
    }),
    [entries, available, acting],
  );
  const changeBox = useCallback((next: FormulaBox) => {
    latestBox.current = next;
    setBox(next);
  }, []);

  const shown = useMemo(() => suggestions(box, boxContext.data), [box, boxContext.data]);

  const {
    changeSettings,
    changeRoster,
    changePresetData,
    markBackedUp,
    importBackup,
    addFrom,
    dismissBackupReminder,
  } = saved;

  async function exportNow() {
    await saved.exportBackup((backup) => {
      downloadBackup(backup);
    });
  }

  function changeOverlays(next: Overlays<HTMLElement>) {
    latestOverlays.current = next;
    setOverlays(next);
  }

  function open(next: Overlay) {
    const focused = document.activeElement;
    const from = focused instanceof HTMLElement && focused !== document.body ? focused : null;
    changeOverlays(opened(latestOverlays.current, next, from));
  }

  function close(which: Overlay["type"]) {
    changeOverlays(closed(latestOverlays.current, which));
  }

  function closeAndReturn(which: Overlay["type"]) {
    const before = latestOverlays.current;
    close(which);
    if (before.open.type === which) setFocusTo({ target: focusBack(before, input.current) });
  }

  useEffect(preloadPalette, []);
  useEffect(() => trackModality(document, document.documentElement), []);

  useEffect(() => {
    focusTo?.target?.focus();
  }, [focusTo]);

  useEffect(() => {
    if (caretTo !== null) input.current?.setSelectionRange(caretTo.at, caretTo.at);
  }, [caretTo]);

  useEffect(() => {
    if (!box.focused) return;
    const follow = () => {
      if (document.activeElement !== input.current) return;
      const at = input.current?.selectionStart ?? null;
      changeBox(stepBox(latestBox.current, { type: "caret", at }, boxContext).box);
    };
    document.addEventListener("selectionchange", follow);
    return () => document.removeEventListener("selectionchange", follow);
  }, [box.focused, boxContext, changeBox]);

  const confirming = overlay.type === "clear-log";

  useEffect(() => {
    if (confirming) confirmYes.current?.focus();
  }, [confirming]);

  function openPalette(next: boolean) {
    if (next) open({ type: "palette" });
    else close("palette");
  }

  function paletteFocus(): HTMLElement | null {
    const now = latestOverlays.current;
    if (now.open.type !== "none" && document.activeElement instanceof HTMLElement) {
      return document.activeElement;
    }
    return focusBack(now, input.current);
  }

  function openSide(next: boolean) {
    if (next) open({ type: "side" });
    else close("side");
  }

  function openHelp(next: boolean) {
    if (next) open({ type: "help" });
    else close("help");
  }

  function openSettings(next: boolean) {
    if (next) open({ type: "settings" });
    else close("settings");
  }

  function closePreset() {
    closeAndReturn("preset");
  }

  function closeCharacter() {
    closeAndReturn("character");
  }

  function closeVariable() {
    closeAndReturn("variable");
  }

  function cancelClear() {
    closeAndReturn("clear-log");
  }

  function startClear() {
    open({ type: "clear-log" });
  }

  useEffect(() => {
    const timer =
      undo === null
        ? undefined
        : setTimeout(() => {
            setUndo(null);
          }, UNDO_WINDOW_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [undo]);

  function runUndo() {
    const pending = undo;
    setUndo(null);
    void pending?.restore();
  }

  function clearLog() {
    close("clear-log");
    const cleared = entries;
    saved.clearLog();
    setUndo({
      message: "Roll log cleared.",
      restore: () => {
        saved.restoreLog(cleared);
      },
    });
    input.current?.focus();
  }

  function rollLine(text: string, from: RollSource = "preset") {
    const report = roll(text, dieSource(), {
      globalPresets: presets ?? {},
      character: acting ?? undefined,
    });
    if ("error" in report) {
      const error =
        acting === null
          ? report.error
          : namedFor(report.error, acting.name, characterTitle(acting));
      setAnnouncement(`Can’t roll ${text}: ${errorText(error)}`);
      if (from === "preset") {
        saved.addRoll(text, { error });
        return true;
      }
      setFailure({ report: error, character: acting?.name ?? null });
      return false;
    }
    setFailure(null);
    captureRoll(report.ok.rolls, from);
    saved.addRoll(text, report);
    setRolled({ id: saved.state().entries.at(-1)?.id ?? null });
    const { preset } = report.ok;
    const what = preset === null ? text : `${preset[0]} (${preset[1]})`;
    setAnnouncement(`Rolled ${what}: ${report.ok.rolls.map(spoken).join(", ")}`);
    return true;
  }

  async function savePreset(
    name: string,
    formula: string,
    scope: PresetScope,
    from: PresetRef | null,
  ) {
    await changePresetData((data) =>
      presetSaved(
        data,
        { character: acting?.name ?? data.roster.active, name, scope, formula },
        from,
      ),
    );
  }

  async function removePreset(ref: PresetRef) {
    setUndo(
      await changeUndoably(changePresetData, `Deleted preset ${ref.name}.`, (data) =>
        presetRemoved(data, { ...ref, character: acting?.name ?? data.roster.active }),
      ),
    );
  }

  function runPalette(row: PaletteRow) {
    const action = row.action;
    switch (action.type) {
      case "roll":
        close("palette");
        rollLine(action.name);
        return;
      case "switch":
        close("palette");
        void changeRoster((r) => switchCharacter(r, action.name));
        return;
      case "edit-preset":
        open({ type: "preset", mode: { kind: "edit", name: action.name, scope: action.scope } });
        return;
      case "edit-character":
        open({ type: "character", mode: { kind: "edit", name: action.name } });
        return;
      case "edit-variable":
        open({ type: "variable", mode: { kind: "edit", name: action.name } });
        return;
      case "command":
        switch (action.id) {
          case "new-preset":
            open({ type: "preset", mode: { kind: "new", formula: formula.trim() } });
            return;
          case "new-character":
            open({ type: "character", mode: { kind: "new" } });
            return;
          case "new-variable":
            open({ type: "variable", mode: { kind: "new" } });
            return;
          case "export":
            close("palette");
            void exportNow();
            return;
          case "help": {
            open({ type: "help" });
            return;
          }
          case "settings":
          case "import":
            open({ type: "settings" });
            return;
          case "clear-log":
            open({ type: "clear-log" });
            return;
        }
    }
  }

  function focusLog(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    const items = log.current?.querySelectorAll<HTMLElement>('[role="treeitem"]');
    if (!items || items.length === 0) return;
    event.preventDefault();
    const current = log.current?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]');
    (current ?? items[items.length - 1])?.focus();
  }
  function send(event: BoxEvent, keyboard?: KeyboardEvent) {
    const result = stepBox(latestBox.current, event, boxContext);
    if (result.box.text !== latestBox.current.text) setFailure(null);
    changeBox(result.box);
    if (result.handled) keyboard?.preventDefault();
    const { effect } = result;
    if (effect?.type === "caret") {
      setCaretTo({ at: effect.at });
      input.current?.focus();
    }
    if (effect?.type === "roll" && !rollLine(effect.text, effect.from)) {
      changeBox({ ...result.box, fresh: false });
    }
    if (effect?.type === "log" && keyboard) focusLog(keyboard);
  }
  const failedBeforeLoad = failure !== null && failure.character === null;
  const loaded = available !== null;
  const rollAgain = useEffectEvent(() => {
    send({ type: "submit" });
  });
  useEffect(() => {
    if (failedBeforeLoad && loaded) rollAgain();
  }, [failedBeforeLoad, loaded]);
  function typeFormula(text: string) {
    send({ type: "type", text });
  }
  function fillExample(text: string) {
    close("help");
    send({ type: "type", text });
    setCaretTo({ at: text.length });
  }

  function tapKeypad(text: string) {
    send({ type: "type", text, caret: null });
  }
  function pickSuggestion(candidate: string) {
    send({ type: "pick", candidate });
  }
  function submit(event?: FormEvent) {
    event?.preventDefault();
    send({ type: "submit" });
  }
  function formulaKeys(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const modified = event.altKey || event.ctrlKey || event.metaKey;
    const caret = input.current?.selectionStart ?? null;
    send({ type: "key", key: event.key, shift: event.shiftKey, modified, caret }, event);
  }
  const swipe = useSwipeClose(() => {
    close("side");
  });

  const panels = (
    <>
      <CharacterPanel
        roster={roster}
        active={acting}
        onSwitch={(name) => void changeRoster((r) => switchCharacter(r, name))}
        onNew={() => open({ type: "character", mode: { kind: "new" } })}
        onEdit={(name) => open({ type: "character", mode: { kind: "edit", name } })}
        onNewVariable={() => open({ type: "variable", mode: { kind: "new" } })}
        onEditVariable={(name) => open({ type: "variable", mode: { kind: "edit", name } })}
      />
      <PresetSidebar
        presets={available}
        onRoll={(name) => {
          close("side");
          rollLine(name);
        }}
        onNew={() => open({ type: "preset", mode: { kind: "new", formula: formula.trim() } })}
        onEdit={(name, scope) => open({ type: "preset", mode: { kind: "edit", name, scope } })}
      />
    </>
  );
  const saveInMenu = !wide && (keypadOn || touch || small);
  const saveDisabled = presets === null || acting === null;

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <header className="mx-auto flex w-full max-w-5xl shrink-0 items-center gap-space-2 px-space-4 py-space-1 md:py-space-4">
        <span className="shrink-0">
          <svg
            data-wordmark
            className="h-5 w-auto text-ink md:h-10"
            viewBox="70 -714 2479 728"
            width={174}
            height={51}
            aria-hidden="true"
            focusable="false"
          >
            <path
              fill="currentColor"
              d="M70 0V-496H194V-440H212Q223 -470 248.5 -484Q274 -498 308 -498H368V-386H306Q258 -386 227 -360.5Q196 -335 196 -282V0Z M692 14Q618 14 559 -16Q500 -46 466 -103Q432 -160 432 -240V-256Q432 -336 466 -393Q500 -450 559 -480Q618 -510 692 -510Q766 -510 825 -480Q884 -450 918 -393Q952 -336 952 -256V-240Q952 -160 918 -103Q884 -46 825 -16Q766 14 692 14ZM692 -98Q750 -98 788 -135.5Q826 -173 826 -243V-253Q826 -323 788.5 -360.5Q751 -398 692 -398Q634 -398 596 -360.5Q558 -323 558 -253V-243Q558 -173 596 -135.5Q634 -98 692 -98Z M1058 0V-700H1184V0Z M1314 0V-700H1440V0Z M1570 0V-496H1696V0ZM1633 -554Q1599 -554 1575.5 -576Q1552 -598 1552 -634Q1552 -670 1575.5 -692Q1599 -714 1633 -714Q1668 -714 1691 -692Q1714 -670 1714 -634Q1714 -598 1691 -576Q1668 -554 1633 -554Z M1826 0V-496H1950V-431H1968Q1980 -457 2013 -480.5Q2046 -504 2113 -504Q2171 -504 2214.5 -477.5Q2258 -451 2282 -404.5Q2306 -358 2306 -296V0H2180V-286Q2180 -342 2152.5 -370Q2125 -398 2074 -398Q2016 -398 1984 -359.5Q1952 -321 1952 -252V0Z"
            />
            <rect
              data-wordmark-cursor
              className="wordmark-cursor"
              x="2180"
              y="-107.1"
              width="369"
              height="107.1"
            />
          </svg>
        </span>
        <h1 className="sr-only">rollin</h1>
        <div className="ml-auto flex min-w-0 items-center gap-space-1 md:gap-space-2">
          {!wide && (
            <Dialog open={overlay.type === "side"} onOpenChange={openSide}>
              <DialogTrigger
                aria-label={
                  acting === null
                    ? "Characters and presets"
                    : `Character: ${characterTitle(acting)}`
                }
                render={<Button type="button" variant="outline" size="sm" />}
                className="min-w-0 max-w-40"
              >
                <span className="truncate">
                  {acting === null ? "Characters" : characterTitle(acting)}
                </span>
                <span className="text-ink-muted">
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
                    <path d="M4 6 8 10 12 6" />
                  </svg>
                </span>
              </DialogTrigger>
              <DialogBackdrop className="scrim fixed inset-0 bg-ground/60" />
              <DialogContent
                {...swipe}
                className="slide-over touch-pan-y fixed inset-y-0 left-0 flex w-slide-over flex-col gap-space-4 overflow-y-auto border-r border-line bg-ground p-space-4 text-ink"
              >
                <div className="flex items-center justify-between gap-space-2">
                  <DialogTitle className="m-0 text-base font-semibold">
                    Characters and presets
                  </DialogTitle>
                  <DialogClose render={<Button type="button" variant="ghost" size="sm" />}>
                    Close
                  </DialogClose>
                </div>
                <DialogDescription className="sr-only">
                  Switch character, edit variables, and roll saved presets.
                </DialogDescription>
                {panels}
              </DialogContent>
            </Dialog>
          )}
          <CommandPalette
            rows={rows}
            open={overlay.type === "palette"}
            onOpenChange={openPalette}
            onRun={runPalette}
            finalFocus={paletteFocus}
          />
          <HelpDialog
            open={overlay.type === "help"}
            onOpenChange={openHelp}
            onUse={fillExample}
            finalFocus={paletteFocus}
          />
          <SettingsDialog
            settings={settings}
            onChange={changeSettings}
            storage={saved.storage}
            onExported={markBackedUp}
            onImported={importBackup}
            onAdded={addFrom}
            open={overlay.type === "settings"}
            onOpenChange={openSettings}
          />
        </div>
      </header>

      {update.available && (
        <div
          role="status"
          className="mx-auto mb-space-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-space-3 rounded-surface border border-line bg-ground px-space-3 py-space-2 text-sm"
        >
          <span>A new version of rollin is ready.</span>
          <Button type="button" onClick={update.reload} variant="primary" size="sm">
            Reload to update
          </Button>
        </div>
      )}

      {backupDue && (
        <div
          role="status"
          className="mx-auto mb-space-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-space-3 rounded-surface border border-line bg-ground px-space-3 py-space-2 text-sm"
        >
          <span>Your characters and presets live only in this browser. Save a backup file?</span>
          <Button type="button" onClick={() => void exportNow()} variant="primary" size="sm">
            Export backup
          </Button>
          <Button type="button" onClick={dismissBackupReminder} variant="ghost" size="sm">
            Not now
          </Button>
        </div>
      )}

      {undo !== null && (
        <div
          role="status"
          className="mx-auto mb-space-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-space-3 rounded-surface border border-line bg-ground px-space-3 py-space-2 text-sm"
        >
          <span>{undo.message}</span>
          <Button type="button" onClick={runUndo} variant="primary" size="sm">
            Undo
          </Button>
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 gap-space-6 px-space-4">
        {wide && (
          <div
            data-sidebar=""
            ref={sidebar}
            className={`scroll-fade flex w-64 shrink-0 flex-col gap-space-5 overflow-y-auto pr-space-1 pb-space-4 ${roster === null ? "invisible" : ""}`}
          >
            {panels}
          </div>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-space-2">
          <RollLog
            entries={entries}
            treeRef={log}
            rolled={rolled}
            compact={saveInMenu}
            presets={wide ? "sidebar" : "menu"}
            onEscape={() => input.current?.focus()}
            onExample={(text) => {
              rollLine(text, "input");
            }}
            onClear={startClear}
            confirm={
              confirming && entries.length > 0 ? (
                <div
                  role="group"
                  aria-label="Confirm clear"
                  className="flex flex-wrap items-center gap-space-3 text-sm"
                >
                  <span>Clear the whole roll log?</span>
                  <Button
                    type="button"
                    ref={confirmYes}
                    onClick={clearLog}
                    variant="destructive"
                    size="sm"
                  >
                    Yes, clear
                  </Button>
                  <Button type="button" onClick={cancelClear} variant="ghost" size="sm">
                    Cancel
                  </Button>
                </div>
              ) : null
            }
          />

          {!kept && (
            <p className="m-0 text-sm text-ink-muted">
              Your browser is blocking storage, so the roll log, your presets and your settings
              won’t be kept when you close or reload this page.
            </p>
          )}

          <div role="status" className="sr-only">
            {announcement}
          </div>
        </div>
      </div>

      {!wide && (
        <div className="mx-auto w-full max-w-5xl shrink-0 px-space-4">
          <PresetChips
            presets={available}
            onRoll={(name) => {
              rollLine(name);
            }}
          />
        </div>
      )}

      <form onSubmit={submit} className="shrink-0 border-t border-line bg-ground">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-space-2 px-space-4 py-space-1 md:py-space-3">
          {shownFailure !== null && (
            <div id="formula-error" data-formula-error>
              <ErrorBody error={shownFailure} presets={wide ? "sidebar" : "menu"} />
            </div>
          )}
          <div className="flex items-end gap-space-1 md:gap-space-2">
            <Field name="formula" className="relative flex min-w-0 flex-1 flex-col gap-space-1">
              <FieldLabel className="text-sm text-ink max-md:sr-only">Formula</FieldLabel>
              <Textarea
                value={formula}
                rows={1}
                autoResize
                onValueChange={typeFormula}
                aria-invalid={shownFailure === null ? undefined : true}
                aria-describedby={shownFailure === null ? undefined : "formula-error"}
                placeholder="2d6+3"
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={!touch}
                ref={input}
                onKeyDown={formulaKeys}
                onFocus={(event) => {
                  send({ type: "focus", focused: true, caret: event.currentTarget.selectionStart });
                }}
                onBlur={() => {
                  send({ type: "focus", focused: false, caret: null });
                }}
                aria-autocomplete="list"
                aria-controls={shown.open ? "formula-completions" : undefined}
                aria-activedescendant={
                  shown.open ? `formula-completions-${shown.active}` : undefined
                }
                className="min-h-10 max-md:min-h-11 max-h-40 w-full resize-none rounded-control border border-ink-muted/75 bg-ground px-space-3 py-space-2 max-md:py-space-3 font-mono text-ink aria-invalid:border-signal-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
              />
              {shown.open && (
                <CompletionList
                  id="formula-completions"
                  candidates={shown.candidates}
                  active={shown.active}
                  onPick={pickSuggestion}
                />
              )}
            </Field>
            <Button
              type="button"
              aria-label="Keypad"
              aria-pressed={keypadOn}
              onClick={() => changeSettings({ ...settings, keypad: keypadOn ? "off" : "on" })}
              variant="outline"
              size="icon-lg"
              className="aria-pressed:border-signal-ink aria-pressed:bg-signal-ink/10 aria-pressed:text-signal-ink"
            >
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                {[3, 8, 13].flatMap((x) =>
                  [3, 8, 13].map((y) => (
                    <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" fill="currentColor" />
                  )),
                )}
              </svg>
            </Button>
            {saveInMenu && (
              <Menu
                onAction={(value) => {
                  if (value === "save") {
                    open({ type: "preset", mode: { kind: "new", formula: formula.trim() } });
                  }
                  if (value === "clear") startClear();
                }}
              >
                <MenuTrigger
                  aria-label="More"
                  className={buttonVariants({ variant: "outline", size: "icon-lg" })}
                >
                  <svg
                    viewBox="0 0 16 16"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                    className="inline-block shrink-0 align-middle"
                  >
                    <circle cx="3.5" cy="8" r="0.75" fill="currentColor" />
                    <circle cx="8" cy="8" r="0.75" fill="currentColor" />
                    <circle cx="12.5" cy="8" r="0.75" fill="currentColor" />
                  </svg>
                </MenuTrigger>
                <MenuContent
                  side="top"
                  align="end"
                  className="pop min-w-44 rounded-surface border border-line bg-ground p-space-1 text-sm text-ink"
                >
                  <MenuItem
                    value="save"
                    disabled={saveDisabled}
                    className="flex min-h-11 cursor-default items-center rounded-control px-space-3 data-[highlighted]:bg-ink/5 aria-disabled:text-ink-muted"
                  >
                    Save as preset
                  </MenuItem>
                  <MenuItem
                    value="clear"
                    disabled={entries.length === 0}
                    className="flex min-h-11 cursor-default items-center rounded-control px-space-3 data-[highlighted]:bg-ink/5 aria-disabled:text-ink-muted"
                  >
                    Clear roll log
                  </MenuItem>
                </MenuContent>
              </Menu>
            )}
            {!keypadOn && (
              <Button type="submit" variant="primary" size="lg">
                Roll
              </Button>
            )}
            {!saveInMenu && (
              <Button
                type="button"
                disabled={saveDisabled}
                onClick={() =>
                  open({ type: "preset", mode: { kind: "new", formula: formula.trim() } })
                }
                variant="secondary"
                size="lg"
              >
                Save as preset
              </Button>
            )}
          </div>
          {keypadOn && (
            <Keypad
              formula={formula}
              fresh={box.fresh}
              onChange={tapKeypad}
              onRoll={() => submit()}
            />
          )}
        </div>
      </form>

      {overlay.type === "character" && roster !== null && (
        <CharacterDialog
          mode={overlay.mode}
          roster={roster}
          onSave={async (character) => changeRoster((r) => saveCharacter(r, character))}
          onDelete={async (name) => {
            const gone = roster.characters.find((c) => c.name === name);
            setUndo(
              await changeUndoably(
                changePresetData,
                `Deleted ${gone === undefined ? name : characterTitle(gone)}.`,
                (data) => ({ ...data, roster: removeCharacter(data.roster, name) }),
              ),
            );
          }}
          onClose={closeCharacter}
        />
      )}

      {overlay.type === "variable" && acting !== null && (
        <VariableDialog
          mode={overlay.mode}
          character={acting}
          onSave={async (name, value, from) =>
            changeRoster((r) => setVariable(r, acting.name, name, value, from))
          }
          onDelete={async (name) => {
            setUndo(
              await changeUndoably(changePresetData, `Removed @${name}.`, (data) => ({
                ...data,
                roster: removeVariable(data.roster, acting.name, name),
              })),
            );
          }}
          onClose={closeVariable}
        />
      )}

      {overlay.type === "preset" && presets !== null && acting !== null && (
        <PresetDialog
          mode={overlay.mode}
          presets={presets}
          character={acting}
          onSave={savePreset}
          onDelete={removePreset}
          onClose={closePreset}
        />
      )}
    </main>
  );
}
