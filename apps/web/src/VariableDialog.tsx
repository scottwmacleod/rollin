import { validateVariableName } from "@rollin/engine";
import { type FormEvent, useState } from "react";

import type { Character } from "./characters";
import { characterTitle } from "./characters";
import { FIELD, OVERLAY } from "./dialogStyles";
import {
  Button,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  Input,
} from "./ui";

export type VariableDialogMode = { kind: "new" } | { kind: "edit"; name: string };

export function parseValue(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[-+]?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) ? (n === 0 ? 0 : n) : null;
}

export function VariableDialog({
  mode,
  character,
  onSave,
  onDelete,
  onClose,
}: {
  mode: VariableDialogMode;
  character: Character;
  onSave: (name: string, value: number, from: string | null) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const editing = mode.kind === "edit" ? mode.name : null;
  const [name, setName] = useState(editing ?? "");
  const [value, setValue] = useState(editing === null ? "" : String(character.vars[editing] ?? ""));
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const typed = name.trim().replace(/^@/, "");
  const stored = validateVariableName(typed);
  const nameProblem =
    typed === "" || stored !== null
      ? null
      : "names start with a letter and use only letters, digits or '_'";
  const replaces = stored !== null && stored !== editing && stored in character.vars;
  const parsed = parseValue(value);
  const valueProblem = value.trim() === "" || parsed !== null ? null : "must be a whole number";
  const ready = stored !== null && parsed !== null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (stored === null || parsed === null || saving) return;
    setSaving(true);
    try {
      await onSave(stored, parsed, editing);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (editing === null) return;
    setSaving(true);
    try {
      await onDelete(editing);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open closeOnOutsidePress={false} onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop className="scrim fixed inset-0 bg-ground/60" />
      <DialogContent className={OVERLAY}>
        <form onSubmit={save} className="flex flex-col gap-space-4">
          <div className="flex flex-col gap-space-1">
            <DialogTitle className="m-0 text-base font-semibold">
              {editing === null ? "New variable" : `Edit @${editing}`}
            </DialogTitle>
            <DialogDescription className="m-0 text-sm text-ink-muted">
              A whole number on {characterTitle(character)}. Use it in a formula as @name, as in
              d20+@str.
            </DialogDescription>
          </div>

          <Field
            name="name"
            invalid={nameProblem === null ? undefined : true}
            className="flex flex-col gap-space-1"
          >
            <FieldLabel className="text-sm text-ink">Name</FieldLabel>
            <Input
              value={name}
              onValueChange={setName}
              placeholder="str"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              autoFocus={editing === null}
              className={FIELD}
            />
            {nameProblem !== null && (
              <FieldError match className="text-sm text-signal-ink">
                {nameProblem}
              </FieldError>
            )}
            {replaces && (
              <span className="text-sm text-ink-muted">
                @{stored} is already set on {characterTitle(character)}. Saving replaces it.
              </span>
            )}
          </Field>

          <Field
            name="value"
            invalid={valueProblem === null ? undefined : true}
            className="flex flex-col gap-space-1"
          >
            <FieldLabel className="text-sm text-ink">Value</FieldLabel>
            <Input
              value={value}
              onValueChange={setValue}
              placeholder="3"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              autoFocus={editing !== null}
              className={FIELD}
            />
            {valueProblem !== null && (
              <FieldError match className="text-sm text-signal-ink">
                {valueProblem}
              </FieldError>
            )}
          </Field>

          {confirming && editing !== null ? (
            <div
              role="group"
              aria-label="Confirm delete"
              className="flex flex-wrap items-center gap-space-3 text-sm"
            >
              <span>Remove @{editing}?</span>
              <Button
                type="button"
                onClick={remove}
                disabled={saving}
                variant="destructive"
                size="sm"
              >
                Yes, remove
              </Button>
              <Button type="button" onClick={() => setConfirming(false)} variant="ghost" size="sm">
                Keep it
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-space-1 md:gap-space-2">
              {editing !== null && (
                <Button
                  type="button"
                  onClick={() => setConfirming(true)}
                  variant="ghost"
                  className="text-signal-ink"
                >
                  Remove
                </Button>
              )}
              <div className="ml-auto flex items-center gap-space-1 md:gap-space-2">
                <DialogClose render={<Button type="button" variant="ghost" />}>Cancel</DialogClose>
                <Button type="submit" disabled={!ready || saving} variant="primary">
                  {replaces ? "Replace" : "Save"}
                </Button>
              </div>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
