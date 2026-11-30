import { roll } from "@rollin/engine";
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";

import { captureRoll, type RollSource } from "./analytics";
import { downloadBackup } from "./backup";
import { CharacterDialog } from "./CharacterDialog";
import { CharacterPanel } from "./CharacterPanel";
import {
  activeCharacter,
  addCharacter,
  removeCharacter,
  removeVariable,
  renameCharacter,
  setCharacterRules,
  setVariable,
  sortedCharacters,
  switchCharacter,
} from "./characters";
import { CommandPalette } from "./CommandPalette";
import { dieSource } from "./dice";
import type { BoxEvent, FormulaBox } from "./formulaBox";
import { EMPTY_BOX, stepBox, suggestions } from "./formulaBox";
import { CompletionList } from "./FormulaCompletion";
import { pastFormulas } from "./history";
import { Keypad } from "./Keypad";
import type { Overlay, Overlays } from "./overlay";
import { closed, focusBack, NO_OVERLAY, opened } from "./overlay";
import { type PaletteRow, paletteRows } from "./palette";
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
import { spoken } from "./Result";
import { RollLog } from "./RollLog";
import { SettingsDialog } from "./SettingsDialog";
import { useSwipeClose } from "./swipeClose";
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldLabel,
  Input,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "./ui";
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
  const [overlays, setOverlays] = useState<Overlays<HTMLElement>>(NO_OVERLAY);
  const latestOverlays = useRef<Overlays<HTMLElement>>(NO_OVERLAY);
  const overlay = overlays.open;
  const [rollCount, setRollCount] = useState(0);
  const confirmYes = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<HTMLElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const update = useUpdate();
  const wide = useMedia(WIDE);
  useScrollEdges(sidebar, wide);
  const touch = useMedia(TOUCH);
  const small = useMedia(SMALL);
  const keypadOn = settings.keypad === "on" || (settings.keypad === "auto" && touch);
  const acting = roster === null ? null : activeCharacter(roster);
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
            characters: sortedCharacters(roster).map((c) => c.name),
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

  function clearLog() {
    close("clear-log");
    saved.clearLog();
    input.current?.focus();
  }

  function rollLine(text: string, from: RollSource = "preset") {
    const report = roll(text, dieSource(), {
      globalPresets: presets ?? {},
      character: acting ?? undefined,
    });
    if ("ok" in report) captureRoll(report.ok.rolls, from);
    saved.addRoll(text, report);
    setRollCount((n) => n + 1);
    const preset = "ok" in report ? report.ok.preset : null;
    const what = preset === null ? text : `${preset[0]} (${preset[1]})`;
    setAnnouncement(
      "ok" in report
        ? `Rolled ${what}: ${report.ok.rolls.map(spoken).join(", ")}`
        : `Error: ${report.error.message}`,
    );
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
    await changePresetData((data) =>
      presetRemoved(data, { ...ref, character: acting?.name ?? data.roster.active }),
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
    changeBox(result.box);
    if (result.handled) keyboard?.preventDefault();
    const { effect } = result;
    if (effect?.type === "caret") {
      pendingCaret.current = effect.at;
      input.current?.focus();
    }
    if (effect?.type === "roll") rollLine(effect.text, effect.from);
    if (effect?.type === "log" && keyboard) focusLog(keyboard);
  }
  function typeFormula(text: string) {
    send({ type: "type", text });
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
    send({ type: "key", key: event.key, shift: event.shiftKey, modified }, event);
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
  const barButton =
    "inline-flex h-10 max-md:h-11 items-center justify-center rounded-1 border border-control-line px-3 font-mono text-ui lowercase text-ink-body hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink";

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <header className="mx-auto flex w-full max-w-5xl shrink-0 items-center gap-2 px-4 py-1 md:py-4">
        <span className="shrink-0">
          <svg
            data-wordmark
            className="h-5 w-auto text-ink md:h-10"
            viewBox="0 -717 3760 729"
            width={263}
            height={51}
            aria-hidden="true"
            focusable="false"
          >
            <path
              fill="currentColor"
              d="M493 0L78 0L78-96L210-96L210-438L78-438L78-534L300-534L307-429Q317-471 340-497Q373-534 435-534L552-534L552-435L442-435Q404-435 379-421Q354-407 341-380Q328-353 328-312L328-96L493-96 M840 12Q765 12 708.50-22Q652-56 621-119Q590-182 590-267Q590-352 621-415Q652-478 708.50-512Q765-546 840-546Q915-546 971.50-512Q1028-478 1059-415.50Q1090-353 1090-267Q1090-182 1059-119Q1028-56 971.50-22Q915 12 840 12M840-94Q901-94 934-139.50Q967-185 967-267Q967-349 934-394.50Q901-440 840-440Q779-440 746-394.50Q713-349 713-267Q713-185 746-139.50Q779-94 840-94 M1628 0L1132 0L1132-96L1335-96L1335-550Q1335-580 1318.50-597Q1302-614 1271-614L1152-614L1152-710L1289-710Q1370-710 1411.50-668.50Q1453-627 1453-545L1453-96L1628-96 M2168 0L1672 0L1672-96L1875-96L1875-550Q1875-580 1858.50-597Q1842-614 1811-614L1692-614L1692-710L1829-710Q1910-710 1951.50-668.50Q1993-627 1993-545L1993-96L2168-96 M2728 0L2232 0L2232-96L2436-96L2436-438L2242-438L2242-534L2554-534L2554-96L2728-96L2728 0M2551-605L2431-605L2431-717L2551-717 M2894 0L2776 0L2776-534L2884-534L2887-438Q2896-463 2910-482Q2935-514 2971.50-530Q3008-546 3051-546Q3110-546 3148-520Q3186-494 3205-448.50Q3224-403 3224-345L3224 0L3106 0L3106-317Q3106-381 3082.50-413Q3059-445 3011-445Q2979-445 2952.50-430Q2926-415 2910-385.50Q2894-356 2894-313"
            />
            <rect
              data-wordmark-cursor
              className="wordmark-cursor"
              x="3300"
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
                  acting === null ? "Characters and presets" : `Character: ${acting.name}`
                }
                className="inline-flex h-8 max-md:h-11 min-w-0 max-w-40 items-center gap-2 rounded-1 border border-control-line px-3 text-sm text-ink-body hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
              >
                <span className="truncate font-mono">{acting?.name ?? "Characters"}</span>
                <span aria-hidden="true" className="text-ink-muted">
                  ▾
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
                  <DialogClose
                    render={<Button type="button" />}
                    className="inline-flex h-8 max-md:h-11 items-center rounded-1 border border-control-line px-3 font-mono text-ui lowercase text-ink-body hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
                  >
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
          className="mx-auto mb-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-3 rounded-1 border border-line-strong bg-surface px-3 py-2 text-sm"
        >
          <span>A new version of rollin is ready.</span>
          <Button
            type="button"
            onClick={update.reload}
            className="h-8 max-md:h-11 rounded-1 bg-signal px-3 font-mono text-ui-strong lowercase text-on-signal hover:bg-signal-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
          >
            Reload to update
          </Button>
        </div>
      )}

      {backupDue && (
        <div
          role="status"
          className="mx-auto mb-2 flex w-full max-w-5xl shrink-0 flex-wrap items-center gap-3 rounded-1 border border-line-strong bg-surface px-3 py-2 text-sm"
        >
          <span>Your characters and presets live only in this browser. Save a backup file?</span>
          <Button
            type="button"
            onClick={() => void exportNow()}
            className="h-8 max-md:h-11 rounded-1 bg-signal px-3 font-mono text-ui-strong lowercase text-on-signal hover:bg-signal-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
          >
            Export backup
          </Button>
          <Button
            type="button"
            onClick={dismissBackupReminder}
            className="h-8 max-md:h-11 rounded-1 border border-control-line px-3 font-mono text-ui lowercase text-ink-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
          >
            Not now
          </Button>
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 gap-8 px-4">
        {wide && (
          <div
            data-sidebar=""
            ref={sidebar}
            className="scroll-fade flex w-64 shrink-0 flex-col gap-6 overflow-y-auto pr-1 pb-4"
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
            onEscape={() => input.current?.focus()}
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
                    className="h-8 max-md:h-11 rounded-1 bg-signal px-3 font-mono text-ui-strong lowercase text-on-signal hover:bg-signal-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
                  >
                    Yes, clear
                  </Button>
                  <Button
                    type="button"
                    onClick={cancelClear}
                    className="h-8 max-md:h-11 rounded-1 border border-control-line px-3 font-mono text-ui lowercase text-ink-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
                  >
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
          <PresetChips presets={available} onRoll={rollLine} />
        </div>
      )}

      <form onSubmit={submit} className="shrink-0 border-t border-line bg-ground">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-1 md:py-3">
          <div className="flex items-end gap-1 md:gap-2">
            <Field name="formula" className="relative flex min-w-0 flex-1 flex-col gap-1">
              <FieldLabel className="text-sm text-ink-body max-md:sr-only">Formula</FieldLabel>
              <Input
                value={formula}
                onValueChange={typeFormula}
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
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={shown.open}
                aria-controls={shown.open ? "formula-completions" : undefined}
                aria-activedescendant={
                  shown.open ? `formula-completions-${shown.active}` : undefined
                }
                className="h-10 max-md:h-11 w-full rounded-1 border border-control-line bg-surface px-3 font-mono text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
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
              className={`${barButton} w-10 max-md:w-11 px-0 aria-pressed:border-signal aria-pressed:bg-signal-tint aria-pressed:text-signal-ink`}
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
                <MenuTrigger aria-label="More" className={`${barButton} w-10 max-md:w-11 px-0`}>
                  <span aria-hidden="true">⋯</span>
                </MenuTrigger>
                <MenuContent
                  side="top"
                  align="end"
                  className="pop min-w-44 rounded-1 border border-line-strong bg-surface p-1 font-mono text-ui lowercase text-ink"
                >
                  <MenuItem
                    value="save"
                    disabled={saveDisabled}
                    className="flex min-h-11 cursor-default items-center rounded-0 px-3 data-[highlighted]:bg-surface-hover aria-disabled:text-ink-muted"
                  >
                    Save as preset
                  </MenuItem>
                  <MenuItem
                    value="clear"
                    disabled={entries.length === 0}
                    className="flex min-h-11 cursor-default items-center rounded-0 px-3 data-[highlighted]:bg-surface-hover aria-disabled:text-ink-muted"
                  >
                    Clear roll log
                  </MenuItem>
                </MenuContent>
              </Menu>
            )}
            {!keypadOn && (
              <Button
                type="submit"
                className="press inline-flex h-10 max-md:h-11 items-center justify-center rounded-1 bg-signal px-5 font-mono text-ui-strong lowercase text-on-signal hover:bg-signal-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
              >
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
                className={`${barButton} px-4 disabled:opacity-50`}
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
          onSave={async (name, from, rules) =>
            changeRoster((r) =>
              setCharacterRules(
                from === null ? addCharacter(r, name) : renameCharacter(r, from, name),
                name,
                rules,
              ),
            )
          }
          onDelete={async (name) => changeRoster((r) => removeCharacter(r, name))}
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
          onDelete={async (name) => changeRoster((r) => removeVariable(r, acting.name, name))}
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
