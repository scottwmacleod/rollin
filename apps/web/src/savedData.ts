import type { AddResult, Backup, BackupState, Choices, Incoming } from "./backup";
import {
  applyAdd,
  applyBackup,
  BACKUP_STATE_KEY,
  buildBackup,
  fingerprint,
  trackState,
} from "./backup";
import type { Roster } from "./characters";
import { CHARACTERS_KEY, cleanRoster, DEFAULT_ROSTER, loadRoster } from "./characters";
import type { PresetData, PresetMap } from "./presets";
import { cleanPresets, dropsAPreset, loadPresets, PRESETS_KEY } from "./presets";
import { reminderClock } from "./reminderClock";
import type { Entry } from "./Result";
import { addEntry, cleanLog, loadLog, mergeLoaded, ROLL_LOG_KEY, saveLog } from "./rollLog.ts";
import { isFirstVisit } from "./sample";
import type { Settings } from "./settings";
import {
  DEFAULT_SETTINGS,
  loadSettings,
  parseSettings,
  SETTINGS_KEY,
  saveSettings,
} from "./settings";
import type { Storage } from "./storage";
import { orElse, quietly } from "./storage/safely";

export interface SavedState {
  entries: Entry[];
  settings: Settings;
  backupState: BackupState;
  backupDue: boolean;
  presets: PresetMap | null;
  roster: Roster | null;
  kept: boolean;
}

export interface SavedData {
  state: () => SavedState;
  subscribe: (listener: () => void) => () => void;
  start: (open: () => Promise<{ storage: Storage; kept: boolean }>) => () => void;
  storage: () => Storage | null;
  addRoll: (input: string, report: Entry["report"]) => void;
  clearLog: () => void;
  restoreLog: (entries: Entry[]) => void;
  changeSettings: (next: Settings) => void;
  dismissBackupReminder: () => void;
  changeRoster: (apply: (roster: Roster) => Roster) => Promise<void>;
  changePresetData: (apply: (data: PresetData) => PresetData) => Promise<void>;
  exportBackup: (hand: (backup: Backup) => void) => Promise<void>;
  markBackedUp: (backup: Backup) => void;
  importBackup: (backup: Backup) => Promise<void>;
  addFrom: (incoming: Incoming, choices: Choices) => Promise<AddResult>;
}

function changedParts(before: PresetData, after: PresetData): Partial<SavedState> {
  const parts: Partial<SavedState> = {};
  if (after.globalPresets !== before.globalPresets) parts.presets = after.globalPresets;
  if (after.roster !== before.roster) parts.roster = cleanRoster(after.roster);
  return parts;
}

export function createSavedData(now = Date.now, firstVisit = DEFAULT_ROSTER): SavedData {
  let current: SavedState = {
    entries: [],
    settings: DEFAULT_SETTINGS,
    backupState: {},
    backupDue: false,
    presets: null,
    roster: null,
    kept: true,
  };
  let storage: Storage | null = null;
  let settingsChangedEarly = false;
  const listeners = new Set<() => void>();
  const reminder = reminderClock(now);

  function update(change: (state: SavedState) => Partial<SavedState>): void {
    const next = { ...current, ...change(current) };
    current = { ...next, backupDue: reminder.due(next.backupState, update) };
    for (const listener of listeners) listener();
  }

  function lost(): void {
    update(() => ({ kept: false }));
  }

  function listen(opened: Storage): () => void {
    const stops = [
      opened.subscribe<unknown>(ROLL_LOG_KEY, (value) => {
        update(() => ({ entries: cleanLog(value) }));
      }),
      opened.subscribe<unknown>(SETTINGS_KEY, (value) => {
        update(() => ({ settings: parseSettings(value) }));
      }),
      opened.subscribe<unknown>(PRESETS_KEY, (value) => {
        update(() => ({ presets: cleanPresets(value) }));
      }),
      opened.subscribe<unknown>(CHARACTERS_KEY, (value) => {
        update(() => ({ roster: cleanRoster(value) }));
      }),
    ];
    return () => {
      for (const stop of stops) stop();
    };
  }

  async function load(
    open: () => Promise<{ storage: Storage; kept: boolean }>,
    live: () => boolean,
  ): Promise<(() => void) | null> {
    const { storage: opened, kept } = await open();
    const saved = await orElse(loadLog(opened), []);
    const savedPresets = await orElse(loadPresets(opened), {});
    const storedRoster = await orElse(opened.get<unknown>(CHARACTERS_KEY), null);
    const firstTime = isFirstVisit(storedRoster, saved.length, Object.keys(savedPresets).length);
    const savedRoster = firstTime ? firstVisit : cleanRoster(storedRoster);
    const savedSettings = await orElse(loadSettings(opened), null);
    const before = (await orElse(opened.get<BackupState>(BACKUP_STATE_KEY), null)) ?? {};
    if (!live()) return null;
    storage = opened;
    const settings = settingsChangedEarly ? current.settings : (savedSettings ?? current.settings);
    const tracked = { characters: savedRoster, globalPresets: savedPresets, settings };
    const backupState = trackState(before, tracked, now());
    if (backupState !== before) void quietly(opened.set(BACKUP_STATE_KEY, backupState));
    const early = current.entries.length > 0;
    update((state) => ({
      kept,
      backupState,
      settings,
      presets: { ...savedPresets, ...state.presets },
      roster: state.roster ?? savedRoster,
      entries: mergeLoaded(saved, state.entries),
    }));
    if (firstTime) void quietly(opened.set(CHARACTERS_KEY, savedRoster), lost);
    if (early) void quietly(saveLog(opened, current.entries), lost);
    if (settingsChangedEarly) void quietly(saveSettings(opened, settings), lost);
    return listen(opened);
  }

  async function begin(
    open: () => Promise<{ storage: Storage; kept: boolean }>,
    live: () => boolean,
    started: (stop: () => void) => void,
  ): Promise<void> {
    let stop: (() => void) | null = null;
    try {
      stop = await load(open, live);
    } catch {
      if (live()) lost();
    }
    if (stop === null) return;
    if (live()) started(stop);
    else stop();
  }

  function changeBackupState(next: BackupState): void {
    update(() => ({ backupState: next }));
    if (storage) void quietly(storage.set(BACKUP_STATE_KEY, next));
  }

  function markBackedUp(backup: Backup): void {
    changeBackupState({ exported: fingerprint(backup.data) });
  }

  async function changePresetData(apply: (data: PresetData) => PresetData): Promise<void> {
    if (storage) {
      try {
        const before = {
          globalPresets: await loadPresets(storage),
          roster: await loadRoster(storage),
        };
        const next = changedParts(before, apply(before));
        const opened = storage;
        const savePresets = async () => {
          if (next.presets) await opened.set(PRESETS_KEY, next.presets);
        };
        const saveRoster = async () => {
          if (next.roster) await opened.set(CHARACTERS_KEY, next.roster);
        };
        if (next.presets && dropsAPreset(before.globalPresets, next.presets)) {
          await saveRoster();
          await savePresets();
        } else {
          await savePresets();
          await saveRoster();
        }
        update(() => next);
        return;
      } catch {
        lost();
      }
    }
    update((state) => {
      const before = { globalPresets: state.presets ?? {}, roster: state.roster ?? DEFAULT_ROSTER };
      return changedParts(before, apply(before));
    });
  }

  function needStorage(): Storage {
    if (!storage) throw new Error("no storage");
    return storage;
  }

  return {
    state: () => current,

    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    start: (open) => {
      let live = true;
      let stop: (() => void) | null = null;
      void begin(
        open,
        () => live,
        (started) => {
          stop = started;
        },
      );
      return () => {
        live = false;
        reminder.stop();
        stop?.();
      };
    },
    storage: () => storage,
    addRoll: (input, report) => {
      update((state) => ({ entries: addEntry(state.entries, input, report) }));
      if (storage) void quietly(saveLog(storage, current.entries), lost);
    },

    clearLog: () => {
      update(() => ({ entries: [] }));
      if (storage) void quietly(storage.delete(ROLL_LOG_KEY), lost);
    },

    restoreLog: (entries) => {
      update((state) => ({ entries: mergeLoaded(entries, state.entries) }));
      if (storage) void quietly(saveLog(storage, current.entries), lost);
    },

    changeSettings: (next) => {
      update(() => ({ settings: next }));
      if (storage) void quietly(saveSettings(storage, next), lost);
      else settingsChangedEarly = true;
    },

    dismissBackupReminder: () => {
      changeBackupState({ ...current.backupState, dismissedAt: now() });
    },
    changePresetData,
    changeRoster: async (apply) => {
      await changePresetData((data) => ({ ...data, roster: apply(data.roster) }));
    },

    exportBackup: async (hand) => {
      if (!storage) return;
      try {
        const backup = await buildBackup(storage, { rollLog: false });
        hand(backup);
        markBackedUp(backup);
      } catch {
        lost();
      }
    },

    markBackedUp,
    importBackup: async (backup) => {
      await applyBackup(needStorage(), backup);
      const { data } = backup;
      update((state) => ({
        roster: data.characters,
        presets: data.globalPresets,
        settings: data.settings,
        entries: data.rollLog ?? state.entries,
      }));
      markBackedUp(backup);
    },

    addFrom: async (incoming, choices) => {
      const opened = needStorage();
      try {
        const result = await applyAdd(opened, incoming, choices);
        update(() => ({ roster: result.roster, presets: result.globalPresets }));
        return result;
      } catch (error) {
        const roster = await orElse(loadRoster(opened), DEFAULT_ROSTER);
        const presets = await orElse(loadPresets(opened), {});
        update(() => ({ roster, presets }));
        throw error;
      }
    },
  };
}
