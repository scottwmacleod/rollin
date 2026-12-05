import { lazy, Suspense, useState } from "react";

import { HEADER_ICON_BUTTON, HeaderLabel, SearchIcon } from "./HeaderLabel";
import type { PaletteRow } from "./palette";
import { useShortcutHint } from "./shortcuts";
import { Button, Dialog, DialogBackdrop, DialogContent, DialogTitle, DialogTrigger } from "./ui";

const PaletteResults = lazy(async () => {
  const loaded = await import("./PaletteResults");
  return { default: loaded.PaletteResults };
});

export function CommandPalette({
  rows,
  open,
  onOpenChange,
  onRun,
  finalFocus,
}: {
  rows: readonly PaletteRow[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRun: (row: PaletteRow) => void;
  finalFocus: () => HTMLElement | null;
}) {
  const [query, setQuery] = useState("");
  const hint = useShortcutHint("k");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setQuery("");
        onOpenChange(next);
      }}
    >
      <DialogTrigger
        shortcut="mod+k"
        render={<Button type="button" variant="ghost" size="sm" />}
        className={HEADER_ICON_BUTTON}
      >
        <HeaderLabel label="Commands" hint={hint} icon={<SearchIcon />} />
      </DialogTrigger>
      <DialogBackdrop className="fixed inset-0 bg-ground/60" />
      <DialogContent
        finalFocus={finalFocus}
        className="fixed top-palette-offset left-1/2 w-palette -translate-x-1/2 rounded-surface border border-line-strong bg-surface p-3 text-ink"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <Suspense fallback={null}>
          <PaletteResults rows={rows} query={query} onQueryChange={setQuery} onRun={onRun} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}
