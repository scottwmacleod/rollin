import type { ErrorReport } from "@rollin/engine";
import { roll } from "@rollin/engine";
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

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
  const [rollCount, setRollCount] = useState(0);
  const [failure, setFailure] = useState<{ report: ErrorReport; character: string | null } | null>(
    null,
  );
  const confirmYes = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<HTMLElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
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
    failure !== null && failure.character === (acting?.name ?? null) ? failure.report : null;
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
  function changeBox(next: FormulaBox) {
    latestBox.current = next;
    setBox(next);
  }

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
    if (before.open.type === which) pendingFocus.current = focusBack(before, input.current);
  }

  useEffect(preloadPalette, []);

  useEffect(() => {
    const back = pendingFocus.current;
    pendingFocus.current = null;
    back?.focus();
  }, [overlays]);

  useEffect(() => {
    const at = pendingCaret.current;
    pendingCaret.current = null;
    if (at !== null) input.current?.setSelectionRange(at, at);
  }, [box]);

  useEffect(() => {
    if (!box.focused) return;
    const follow = () => {
      if (document.activeElement !== input.current) return;
      const at = input.current?.selectionStart ?? null;
      changeBox(stepBox(latestBox.current, { type: "caret", at }, boxContext).box);
    };
    document.addEventListener("selectionchange", follow);
    return () => document.removeEventListener("selectionchange", follow);
  }, [box.focused, boxContext]);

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
      setAnnouncement(`Can't roll ${text}: ${errorText(error)}`);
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
    setRollCount((n) => n + 1);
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
      pendingCaret.current = effect.at;
      input.current?.focus();
    }
    if (effect?.type === "roll" && !rollLine(effect.text, effect.from)) {
      changeBox({ ...result.box, fresh: false });
    }
    if (effect?.type === "log" && keyboard) focusLog(keyboard);
  }
  function typeFormula(text: string) {
    send({ type: "type", text });
  }
  function fillExample(text: string) {
    close("help");
    send({ type: "type", text });
    pendingCaret.current = text.length;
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
      <header className="mx-auto flex w-full max-w-5xl shrink-0 items-center gap-2 px-4 py-1 md:py-4">
        <span className="shrink-0">
          <svg
            data-wordmark
            className="h-5 w-auto text-ink md:h-10"
            viewBox="0 -745 2927 759"
            width={197}
            height={51}
            aria-hidden="true"
            focusable="false"
          >
            <path
              fill="currentColor"
              d="M55.3 0V-256.3V-528H188.9L191 -340.9H208.3Q215 -414.1 233.9 -457.6Q252.9 -501.1 286.5 -520.6Q320.1 -540 368.9 -540Q379.7 -540 392.1 -538.2Q404.4 -536.4 419.1 -531.9L412.6 -358.3Q394.9 -367 375.6 -370.6Q356.4 -374.3 341 -374.3Q304 -374.3 277.4 -358.4Q250.7 -342.6 235.6 -310.8Q220.6 -279 217 -231.1V0Z M721.1 14Q641.6 14 580.8 -16.9Q520 -47.7 485.6 -109.6Q451.1 -171.4 451.1 -264.4Q451.1 -358.6 486 -420.1Q520.9 -481.6 582.1 -511.8Q643.4 -542 722 -542Q802.1 -542 863.1 -511.1Q924.1 -480.3 958.4 -418.8Q992.7 -357.3 992.7 -264Q992.7 -168.4 957.1 -106.6Q921.6 -44.7 859.9 -15.4Q798.3 14 721.1 14ZM725.9 -103.6Q760.4 -103.6 783.6 -120.4Q806.7 -137.1 818.4 -171.1Q830.1 -205.1 830.1 -254.3Q830.1 -307 817.4 -343.2Q804.7 -379.4 780.1 -398.8Q755.4 -418.1 717.7 -418.1Q684.1 -418.1 660.6 -401.4Q637.1 -384.6 625.4 -350.6Q613.7 -316.6 613.7 -266.4Q613.7 -186.1 643.1 -144.9Q672.4 -103.6 725.9 -103.6Z M1065.3 0V-714.3H1224.4V0Z M1323.3 0V-714.3H1482.4V0Z M1581.3 0V-528H1742.6V0ZM1662 -592.4Q1616 -592.4 1591.5 -611.8Q1567 -631.2 1567 -668Q1567 -705.7 1591.5 -725.2Q1616 -744.7 1662 -744.7Q1709 -744.7 1733.5 -725.1Q1758 -705.4 1758 -668.1Q1758 -631.7 1733.5 -612.1Q1709 -592.4 1662 -592.4Z M1841.3 0V-312.6V-528H1972.6L1974 -356.6H1991.3Q2002.3 -418.9 2025.1 -460.1Q2048 -501.3 2085 -521.6Q2122 -542 2174 -542Q2265 -542 2312.1 -479.3Q2359.1 -416.6 2359.1 -282.1V0H2197.1V-263.3Q2197.1 -338 2175.6 -372.5Q2154.1 -407 2111 -407Q2075.3 -407 2051.2 -384.6Q2027.1 -362.1 2014.9 -321.6Q2002.6 -281 2002.6 -225.6V0Z"
            />
            <rect
              data-wordmark-cursor
              className="wordmark-cursor"
              x="2467"
              y="-110"
              width="460"
              height="110"
            />
          </svg>
        </span>
        <h1 className="sr-only">rollin</h1>
        <div className="ml-auto flex min-w-0 items-center gap-2">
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
                className="slide-over touch-pan-y fixed inset-y-0 left-0 flex w-slide-over flex-col gap-4 overflow-y-auto border-r border-line-strong bg-surface p-4 text-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <DialogTitle className="m-0 text-lg font-semibold">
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
          className="mx-auto mb-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-3 rounded-surface border border-line-strong bg-surface px-3 py-2 text-sm"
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
          className="mx-auto mb-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-3 rounded-surface border border-line-strong bg-surface px-3 py-2 text-sm"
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
          className="mx-auto mb-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-3 rounded-surface border border-line-strong bg-surface px-3 py-2 text-sm"
        >
          <span>{undo.message}</span>
          <Button type="button" onClick={runUndo} variant="primary" size="sm">
            Undo
          </Button>
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 gap-8 px-4">
        {wide && (
          <div
            data-sidebar=""
            ref={sidebar}
            className={`scroll-fade flex w-64 shrink-0 flex-col gap-6 overflow-y-auto pr-1 pb-4 ${roster === null ? "invisible" : ""}`}
          >
            {panels}
          </div>
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <RollLog
            entries={entries}
            treeRef={log}
            rollCount={rollCount}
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
                  className="flex flex-wrap items-center gap-3 text-sm"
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
              won't be kept when you close or reload this page.
            </p>
          )}

          <div role="status" className="sr-only">
            {announcement}
          </div>
        </div>
      </div>

      {!wide && (
        <div className="mx-auto w-full max-w-5xl shrink-0 px-4">
          <PresetChips
            presets={available}
            onRoll={(name) => {
              rollLine(name);
            }}
          />
        </div>
      )}

      <form onSubmit={submit} className="shrink-0 border-t border-line bg-ground">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-1 md:py-3">
          {shownFailure !== null && (
            <div id="formula-error" data-formula-error>
              <ErrorBody error={shownFailure} presets={wide ? "sidebar" : "menu"} />
            </div>
          )}
          <div className="flex items-end gap-1 md:gap-2">
            <Field name="formula" className="relative flex min-w-0 flex-1 flex-col gap-1">
              <FieldLabel className="text-sm text-ink-body max-md:sr-only">Formula</FieldLabel>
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
                className="min-h-10 max-md:min-h-11 max-h-40 w-full resize-none rounded-control border border-control-line bg-surface px-3 py-2 max-md:py-2.5 font-mono text-ink aria-invalid:border-danger placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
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
              className="aria-pressed:border-signal-ink aria-pressed:bg-signal-tint aria-pressed:text-signal-ink"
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
                  className="pop min-w-44 rounded-surface border border-line-strong bg-surface p-1 text-ui text-ink"
                >
                  <MenuItem
                    value="save"
                    disabled={saveDisabled}
                    className="flex min-h-11 cursor-default items-center rounded-control px-3 data-[highlighted]:bg-surface-hover aria-disabled:text-ink-muted"
                  >
                    Save as preset
                  </MenuItem>
                  <MenuItem
                    value="clear"
                    disabled={entries.length === 0}
                    className="flex min-h-11 cursor-default items-center rounded-control px-3 data-[highlighted]:bg-surface-hover aria-disabled:text-ink-muted"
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
