import type { AddResult, Backup, Choices, Incoming } from "./backup";
import { BackupSection } from "./BackupSection";
import { HEADER_ICON_BUTTON, HeaderLabel, SettingsIcon } from "./HeaderLabel";
import { KEYPAD_SETTINGS, type KeypadSetting, type Settings } from "./settings";
import { useShortcutHint } from "./shortcuts";
import { SmCredit } from "./SmCredit";
import type { Storage } from "./storage";
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui";

const KEYPAD_LABELS: Record<KeypadSetting, string> = { auto: "Auto", on: "On", off: "Off" };

export function SettingsDialog({
  settings,
  onChange,
  storage,
  onExported,
  onImported,
  onAdded,
  open,
  onOpenChange,
}: {
  settings: Settings;
  onChange: (next: Settings) => void;
  storage: () => Storage | null;
  onExported: (backup: Backup) => void;
  onImported: (backup: Backup) => Promise<void>;
  onAdded: (incoming: Incoming, choices: Choices) => Promise<AddResult>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const hint = useShortcutHint(",");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        shortcut="mod+,"
        render={<Button type="button" variant="ghost" size="sm" />}
        className={HEADER_ICON_BUTTON}
      >
        <HeaderLabel label="Settings" hint={hint} icon={<SettingsIcon />} />
      </DialogTrigger>
      <DialogBackdrop className="scrim fixed inset-0 bg-ground/60" />
      <DialogContent className="dialog-pop fixed top-1/2 left-1/2 w-dialog max-h-dialog-tall -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-surface border border-line bg-ground p-space-5 text-ink">
        <DialogTitle className="m-0 text-base font-semibold">Settings</DialogTitle>
        <DialogDescription className="mt-space-1 mb-space-4 text-sm text-ink">
          Kept in this browser only.
        </DialogDescription>
        <fieldset className="m-0 flex flex-col gap-space-2 border-0 p-0">
          <legend className="mb-space-2 p-0 text-sm text-ink">Dice keypad</legend>
          {KEYPAD_SETTINGS.map((keypad) => (
            <label key={keypad} className="flex items-center gap-space-2 text-sm">
              <input
                type="radio"
                name="keypad"
                value={keypad}
                checked={settings.keypad === keypad}
                onChange={() => onChange({ ...settings, keypad })}
                className="accent-signal-ink"
              />
              {KEYPAD_LABELS[keypad]}
              {keypad === "auto" && <span className="text-ink-muted">(on for touch screens)</span>}
            </label>
          ))}
        </fieldset>
        <BackupSection
          storage={storage}
          onExported={onExported}
          onImported={onImported}
          onAdded={onAdded}
        />
        <div className="mt-space-5 flex justify-end">
          <DialogClose render={<Button type="button" variant="primary" size="sm" />}>
            Done
          </DialogClose>
        </div>
        <div className="mt-space-4 border-t border-line pt-space-3 text-center">
          <SmCredit />
        </div>
      </DialogContent>
    </Dialog>
  );
}
