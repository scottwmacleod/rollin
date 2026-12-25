import type { ReactElement } from "react";

import { FORMULA_HELP } from "./formulaHelp";
import { HEADER_ICON_BUTTON, HeaderLabel } from "./HeaderLabel";
import { useShortcutHint } from "./shortcuts";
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

export function HelpDialog({
  open,
  onOpenChange,
  onUse,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUse: (formula: string) => void;
  finalFocus: () => HTMLElement | null;
}): ReactElement {
  const hint = useShortcutHint("/");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        shortcut="mod+/"
        render={<Button type="button" variant="ghost" size="sm" />}
        className={HEADER_ICON_BUTTON}
      >
        <HeaderLabel
          label="Help"
          hint={hint}
          icon={
            <svg
              viewBox="0 0 16 16"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
              aria-hidden="true"
              focusable="false"
            >
              <circle cx="8" cy="8" r="6.25" />
              <path d="M6.25 6.25a1.75 1.75 0 1 1 2.5 1.6c-.5.25-.75.6-.75 1.15v.5" />
              <circle cx="8" cy="11.5" r="0.5" fill="currentColor" />
            </svg>
          }
        />
      </DialogTrigger>
      <DialogBackdrop className="scrim fixed inset-0 bg-ground/60" />
      <DialogContent
        finalFocus={finalFocus}
        className="dialog-pop fixed top-1/2 left-1/2 flex w-dialog -translate-x-1/2 -translate-y-1/2 flex-col rounded-surface border border-line bg-ground p-space-5 text-ink"
      >
        <DialogTitle className="m-0 text-base font-semibold">Formula help</DialogTitle>
        <DialogDescription className="mt-space-1 mb-space-3 text-sm text-ink">
          Pick an example to put it in the formula box. Letters can be upper or lower case.
        </DialogDescription>
        <div className="scroll-fade -mx-space-1 flex max-h-96 flex-col gap-space-4 overflow-y-auto px-space-1">
          {FORMULA_HELP.map((section, index) => (
            <section key={section.title} aria-labelledby={`help-${String(index)}`}>
              <h3
                id={`help-${String(index)}`}
                className="m-0 mb-space-1 text-sm font-semibold text-ink"
              >
                {section.title}
              </h3>
              <ul className="m-0 flex list-none flex-col p-0">
                {section.rows.map((row) => (
                  <li key={row.formula} className="flex items-center gap-space-3 text-sm">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Use ${row.formula}`}
                      onClick={() => {
                        onUse(row.formula);
                      }}
                      className="w-32 shrink-0 justify-start px-space-2 font-mono"
                    >
                      {row.formula}
                    </Button>
                    <span className="text-ink">{row.meaning}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="mt-space-4 flex justify-end">
          <DialogClose render={<Button type="button" variant="primary" size="sm" />}>
            Done
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
