import type { ErrorReport } from "@rollin/engine";
import type { KeyboardEvent, ReactElement, Ref, RefObject, SubmitEvent } from "react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type { RollSource } from "./analytics";
import type { BoxContext, BoxEvent, FormulaBox } from "./formulaBox";
import { EMPTY_BOX, stepBox, suggestions } from "./formulaBox";
import { CompletionList } from "./FormulaCompletion";
import { Keypad } from "./Keypad";
import { MoreIcon } from "./MoreIcon";
import { ErrorBody } from "./Result";
import {
  Button,
  buttonVariants,
  Field,
  FieldLabel,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Textarea,
} from "./ui";

export interface FormulaBarHandle {
  text: () => string;
  fill: (text: string) => void;
  keypadButton: () => HTMLElement | null;
}

export function FormulaBar({
  ref,
  input,
  context,
  failure,
  retry,
  startFocused,
  keypad,
  saveInMenu,
  canSave,
  canClear,
  onType,
  onRoll,
  onLeave,
  onKeypad,
  onSave,
  onClear,
}: {
  ref: Ref<FormulaBarHandle>;
  input: RefObject<HTMLTextAreaElement | null>;
  context: BoxContext;
  failure: ErrorReport | null;
  retry: boolean;
  startFocused: boolean;
  keypad: boolean;
  saveInMenu: boolean;
  canSave: boolean;
  canClear: boolean;
  onType: () => void;
  onRoll: (text: string, from: RollSource) => boolean;
  onLeave: (event: KeyboardEvent) => void;
  onKeypad: () => void;
  onSave: () => void;
  onClear: () => void;
}): ReactElement {
  const [box, setBox] = useState<FormulaBox>(EMPTY_BOX);
  const keypadButton = useRef<HTMLButtonElement>(null);
  const latestBox = useRef<FormulaBox>(EMPTY_BOX);
  const [caretTo, setCaretTo] = useState<{ at: number } | null>(null);
  const changeBox = useCallback((next: FormulaBox) => {
    latestBox.current = next;
    setBox(next);
  }, []);
  const shown = useMemo(() => suggestions(box, context.data), [box, context.data]);

  const focusAtStart = useEffectEvent(() => {
    if (startFocused) input.current?.focus();
  });
  useLayoutEffect(() => {
    focusAtStart();
  }, []);

  useEffect(() => {
    if (caretTo !== null) input.current?.setSelectionRange(caretTo.at, caretTo.at);
  }, [caretTo, input]);

  useEffect(() => {
    const follow = () => {
      if (document.activeElement !== input.current) return;
      const at = input.current?.selectionStart ?? null;
      changeBox(stepBox(latestBox.current, { type: "caret", at }, context).box);
    };
    if (box.focused) document.addEventListener("selectionchange", follow);
    return () => {
      document.removeEventListener("selectionchange", follow);
    };
  }, [box.focused, context, changeBox, input]);

  function send(event: BoxEvent, keyboard?: KeyboardEvent) {
    const result = stepBox(latestBox.current, event, context);
    if (result.box.text !== latestBox.current.text) onType();
    changeBox(result.box);
    if (result.handled) keyboard?.preventDefault();
    const { effect } = result;
    if (effect?.type === "caret") {
      setCaretTo({ at: effect.at });
      input.current?.focus();
    }
    if (effect?.type === "roll" && !onRoll(effect.text, effect.from)) {
      changeBox({ ...result.box, fresh: false });
    }
    if (effect?.type === "log" && keyboard) onLeave(keyboard);
  }

  const rollAgain = useEffectEvent(() => {
    send({ type: "submit" });
  });
  useEffect(() => {
    if (retry) rollAgain();
  }, [retry]);
  useImperativeHandle(ref, () => ({
    text: () => latestBox.current.text,
    keypadButton: () => keypadButton.current,
    fill: (text) => {
      send({ type: "type", text });
      setCaretTo({ at: text.length });
    },
  }));
  function typeFormula(text: string) {
    send({ type: "type", text });
  }
  function tapKeypad(text: string) {
    send({ type: "type", text, caret: null });
  }
  function pickSuggestion(candidate: string) {
    send({ type: "pick", candidate });
  }
  function submit(event?: SubmitEvent) {
    event?.preventDefault();
    send({ type: "submit" });
  }
  function formulaKeys(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const modified = event.altKey || event.ctrlKey || event.metaKey;
    const caret = input.current?.selectionStart ?? null;
    send({ type: "key", key: event.key, shift: event.shiftKey, modified, caret }, event);
  }

  return (
    <form onSubmit={submit} className="relative z-1 shrink-0 border-t border-line bg-ground">
      <div className="mx-auto flex w-full flex-col gap-space-2 px-space-3 py-space-1 md:px-space-5 md:py-space-3">
        {failure !== null && (
          <div id="formula-error">
            <ErrorBody error={failure} />
          </div>
        )}
        <div className="flex items-end gap-space-1 md:gap-space-2">
          <Field name="formula" className="relative flex min-w-0 flex-1 flex-col gap-space-1">
            <FieldLabel className="text-sm text-ink max-md:sr-only">Formula</FieldLabel>
            <Textarea
              value={box.text}
              rows={1}
              autoResize
              onValueChange={typeFormula}
              aria-invalid={failure === null ? undefined : true}
              aria-describedby={failure === null ? undefined : "formula-error"}
              placeholder="2d6+3"
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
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
              aria-activedescendant={shown.open ? `formula-completions-${shown.active}` : undefined}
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
            ref={keypadButton}
            aria-label="Keypad"
            aria-pressed={keypad}
            onClick={onKeypad}
            variant="outline"
            size="icon-lg"
            className="aria-pressed:border-ink aria-pressed:bg-ink/10"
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
                if (value === "save") onSave();
                if (value === "clear") onClear();
              }}
            >
              <MenuTrigger
                aria-label="More"
                className={buttonVariants({ variant: "outline", size: "icon-lg" })}
              >
                <MoreIcon />
              </MenuTrigger>
              <MenuContent
                side="top"
                align="end"
                className="pop min-w-44 rounded-surface border border-line bg-ground p-space-1 text-sm text-ink"
              >
                <MenuItem
                  value="save"
                  disabled={!canSave}
                  className="flex min-h-11 cursor-default items-center rounded-control px-space-3 data-[highlighted]:bg-ink/5 aria-disabled:text-ink-muted"
                >
                  Save as preset
                </MenuItem>
                <MenuItem
                  value="clear"
                  disabled={!canClear}
                  className="flex min-h-11 cursor-default items-center rounded-control px-space-3 data-[highlighted]:bg-ink/5 aria-disabled:text-ink-muted"
                >
                  Clear roll log
                </MenuItem>
              </MenuContent>
            </Menu>
          )}
          {!keypad && (
            <Button type="submit" variant="primary" size="lg">
              Roll
            </Button>
          )}
          {!saveInMenu && (
            <Button
              type="button"
              disabled={!canSave}
              onClick={onSave}
              variant="secondary"
              size="lg"
            >
              Save as preset
            </Button>
          )}
        </div>
        {keypad && (
          <Keypad
            formula={box.text}
            fresh={box.fresh}
            onChange={tapKeypad}
            onRoll={() => {
              submit();
            }}
          />
        )}
      </div>
    </form>
  );
}
