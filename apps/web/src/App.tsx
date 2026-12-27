import type { ErrorReport } from "@rollin/engine";
import { roll } from "@rollin/engine";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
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
import { countRender } from "./countRender";
import { dieSource } from "./dice";
import { errorText, namedFor } from "./errorText";
import { FormulaBar, type FormulaBarHandle } from "./FormulaBar";
import { HelpDialog } from "./HelpDialog";
import { pastFormulas } from "./history";
import { Icon } from "./Icon";
import { trackModality } from "./modality";
import type { Overlay, Overlays } from "./overlay";
import { closed, focusBack, NO_OVERLAY, opened } from "./overlay";
import { type PaletteRow, paletteRows } from "./palette";
import { copyRollsAsPlainText } from "./plainCopy";
import { preloadPalette } from "./preloadPalette";
import { PresetChips } from "./PresetChips";
import { PresetDialog } from "./PresetDialog";
import { PresetPanel } from "./PresetPanel";
import {
  effectivePresets,
  type PresetRef,
  type PresetScope,
  presetRemoved,
  presetSaved,
} from "./presets";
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
  readyPopups,
} from "./ui";
import type { Undo } from "./undo";
import { changeUndoably, UNDO_WINDOW_MS } from "./undo";
import { SIDEWAYS_PHONE, SMALL, TOUCH, useMedia, WIDE } from "./useMedia";
import type { Rolled } from "./usePickedRoll";
import { useSavedData } from "./useSavedData";
import { VariableDialog } from "./VariableDialog";

function nextAnnouncement(last: { count: number }, text: string) {
  return { text, count: last.count + 1 };
}

export function App() {
  countRender("app");
  const [{ entries, kept, settings, backupDue, presets, roster }, saved] = useSavedData();
  const [announcement, announce] = useReducer(nextAnnouncement, { text: "", count: 0 });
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
  const input = useRef<HTMLTextAreaElement>(null);
  const formulaBar = useRef<FormulaBarHandle>(null);
  const log = useRef<HTMLDivElement>(null);
  const update = useUpdate();
  const wide = useMedia(WIDE);
  const touch = useMedia(TOUCH);
  const small = useMedia(SMALL);
  const sideways = useMedia(SIDEWAYS_PHONE);
  const [sidewaysKeypad, setSidewaysKeypad] = useState(false);
  if (sidewaysKeypad && !sideways) setSidewaysKeypad(false);
  const keypadOn = sideways
    ? sidewaysKeypad
    : settings.keypad === "on" || (settings.keypad === "auto" && touch);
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
    await saved.exportBackup(downloadBackup);
  }

  const changeOverlays = useCallback((next: Overlays<HTMLElement>) => {
    latestOverlays.current = next;
    setOverlays(next);
  }, []);

  const open = useCallback(
    (next: Overlay) => {
      const focused = document.activeElement;
      const from = focused instanceof HTMLElement && focused !== document.body ? focused : null;
      changeOverlays(opened(latestOverlays.current, next, from));
    },
    [changeOverlays],
  );

  const close = useCallback(
    (which: Overlay["type"]) => {
      changeOverlays(closed(latestOverlays.current, which));
    },
    [changeOverlays],
  );

  function closeAndReturn(which: Overlay["type"]) {
    const before = latestOverlays.current;
    close(which);
    if (before.open.type === which) setFocusTo({ target: focusBack(before, input.current) });
  }

  useLayoutEffect(readyPopups, []);
  useEffect(preloadPalette, []);
  useEffect(copyRollsAsPlainText, []);
  useEffect(() => trackModality(document, document.documentElement), []);

  useEffect(() => {
    focusTo?.target?.focus();
  }, [focusTo]);

  const confirming = overlay.type === "clear-log";

  useEffect(() => {
    if (confirming) confirmYes.current?.focus();
  }, [confirming]);

  function toggle(next: boolean, type: "palette" | "side" | "help" | "settings") {
    if (next) open({ type });
    else close(type);
  }

  function paletteFocus(): HTMLElement | null {
    const now = latestOverlays.current;
    if (now.open.type !== "none" && document.activeElement instanceof HTMLElement) {
      return document.activeElement;
    }
    return focusBack(now, input.current);
  }

  const newPreset = useCallback(() => {
    const formula = formulaBar.current?.text().trim() ?? "";
    open({ type: "preset", mode: { kind: "new", formula } });
  }, [open]);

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
    setRolled({ id: null });
    setUndo({
      message: "Roll log cleared.",
      restore: () => {
        saved.restoreLog(cleared);
      },
    });
    input.current?.focus();
  }

  const rollLine = useCallback(
    (text: string, from: RollSource = "preset") => {
      const report = roll(text, dieSource(), {
        globalPresets: presets ?? {},
        character: acting ?? undefined,
      });
      if ("error" in report) {
        const error =
          acting === null
            ? report.error
            : namedFor(report.error, acting.name, characterTitle(acting));
        announce(`Can’t roll ${text}: ${errorText(error)}`);
        if (from === "preset") {
          setFailure(null);
          saved.addRoll(text, { error });
          setRolled({ id: saved.state().entries.at(-1)?.id ?? null });
          return true;
        }
        setFailure({ report: error, character: acting?.name ?? null });
        return false;
      }
      setFailure(null);
      captureRoll(report.ok.rolls, from);
      saved.addRoll(text, report, acting?.vars);
      setRolled({ id: saved.state().entries.at(-1)?.id ?? null });
      const { preset } = report.ok;
      const what = preset === null ? text : `${preset[0]} (${preset[1]})`;
      announce(`Rolled ${what}: ${report.ok.rolls.map(spoken).join(", ")}`);
      return true;
    },
    [acting, presets, saved],
  );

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
            newPreset();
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
    const items = log.current?.querySelectorAll<HTMLElement>('[role="treeitem"]');
    if (!items || items.length === 0) return;
    event.preventDefault();
    const current = log.current?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]');
    (current && current !== items[0] ? current : items[items.length - 1])?.focus();
  }

  function fillExample(text: string) {
    close("help");
    formulaBar.current?.fill(text);
  }

  const swipe = useSwipeClose(() => {
    close("side");
  });

  const panels = useMemo(
    () => (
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
        <PresetPanel
          presets={available}
          onRoll={(name) => {
            close("side");
            rollLine(name);
          }}
          onNew={newPreset}
          onEdit={(name, scope) => open({ type: "preset", mode: { kind: "edit", name, scope } })}
        />
      </>
    ),
    [roster, acting, available, changeRoster, open, close, newPreset, rollLine],
  );
  const chips = useMemo(
    () => (
      <PresetChips
        presets={available}
        active={acting}
        onRoll={(name) => {
          rollLine(name);
        }}
        onNew={newPreset}
        onEditVariable={(name) => open({ type: "variable", mode: { kind: "edit", name } })}
      />
    ),
    [available, acting, rollLine, newPreset, open],
  );
  const saveInMenu = !wide && (keypadOn || touch || small);

  return (
    <main className="flex h-dvh flex-col overflow-hidden">
      <header className="relative z-1 mx-auto flex w-full shrink-0 items-center gap-space-2 px-space-4 py-space-1 md:px-space-5 md:py-space-2">
        <span className="shrink-0">
          <svg
            data-wordmark
            className="h-5 w-auto text-ink md:h-6"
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
          <Dialog
            open={overlay.type === "side"}
            onOpenChange={(next) => {
              toggle(next, "side");
            }}
          >
            <DialogTrigger
              aria-label={
                acting === null ? "Characters and presets" : `Character: ${characterTitle(acting)}`
              }
              render={<Button type="button" variant="outline" size="sm" />}
              className="min-w-0 max-w-40 md:max-w-64"
            >
              <span className="truncate">
                {acting === null ? "Characters" : characterTitle(acting)}
              </span>
              <span className="text-ink-muted">
                <Icon size={12}>
                  <path d="M4 6 8 10 12 6" />
                </Icon>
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
          <CommandPalette
            rows={rows}
            open={overlay.type === "palette"}
            onOpenChange={(next) => {
              toggle(next, "palette");
            }}
            onRun={runPalette}
            finalFocus={paletteFocus}
          />
          <HelpDialog
            open={overlay.type === "help"}
            onOpenChange={(next) => {
              toggle(next, "help");
            }}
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
            onOpenChange={(next) => {
              toggle(next, "settings");
            }}
          />
        </div>
      </header>

      {update.available && (
        <div
          role="status"
          className="mx-auto mb-space-2 flex w-full shrink-0 flex-wrap items-center gap-space-3 rounded-surface border border-line bg-ground px-space-3 py-space-2 text-sm"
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
          className="mx-auto mb-space-2 flex w-full shrink-0 flex-wrap items-center gap-space-3 rounded-surface border border-line bg-ground px-space-3 py-space-2 text-sm"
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
          className="mx-auto mb-space-2 flex w-full shrink-0 flex-wrap items-center gap-space-3 rounded-surface border border-line bg-ground px-space-3 py-space-2 text-sm"
        >
          <span>{undo.message}</span>
          <Button type="button" onClick={runUndo} variant="primary" size="sm">
            Undo
          </Button>
        </div>
      )}

      <div className="mx-auto flex min-h-0 w-full flex-1 px-space-3 md:px-space-5">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-space-2">
          <RollLog
            entries={entries}
            loaded={roster !== null}
            showExamples={roster !== null || !kept}
            treeRef={log}
            rolled={rolled}
            compact={saveInMenu}
            odds={settings.odds === true}
            onOdds={() => {
              changeSettings({ ...settings, odds: settings.odds !== true });
            }}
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
                  <Button
                    type="button"
                    onClick={() => {
                      closeAndReturn("clear-log");
                    }}
                    variant="ghost"
                    size="sm"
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
              won’t be kept when you close or reload this page.
            </p>
          )}

          <div role="status" className="sr-only">
            <span key={announcement.count}>{announcement.text}</span>
          </div>
        </div>
      </div>

      {!(sideways && keypadOn) && (
        <div className="relative z-1 mx-auto w-full shrink-0 px-space-3 md:px-space-5">{chips}</div>
      )}

      <FormulaBar
        ref={formulaBar}
        input={input}
        context={boxContext}
        failure={shownFailure}
        retry={failure !== null && failure.character === null && available !== null}
        startFocused={!touch}
        keypad={keypadOn}
        saveInMenu={saveInMenu}
        canSave={presets !== null && acting !== null}
        canClear={entries.length > 0}
        onType={() => {
          setFailure(null);
        }}
        onRoll={(text, from) => {
          const inKeypad = Boolean(document.activeElement?.closest('[role="group"]'));
          if (sidewaysKeypad) {
            setSidewaysKeypad(false);
            if (inKeypad) setFocusTo({ target: formulaBar.current?.keypadButton() ?? null });
          }
          return rollLine(text, from);
        }}
        onLeave={focusLog}
        onKeypad={() => {
          if (sideways) {
            setSidewaysKeypad(!keypadOn);
            setFailure(null);
          } else changeSettings({ ...settings, keypad: keypadOn ? "off" : "on" });
        }}
        onSave={newPreset}
        onClear={startClear}
      />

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
          onClose={() => {
            closeAndReturn("character");
          }}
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
          onClose={() => {
            closeAndReturn("variable");
          }}
        />
      )}

      {overlay.type === "preset" && presets !== null && acting !== null && (
        <PresetDialog
          mode={overlay.mode}
          presets={presets}
          character={acting}
          onSave={savePreset}
          onDelete={removePreset}
          onClose={() => {
            closeAndReturn("preset");
          }}
        />
      )}
    </main>
  );
}
