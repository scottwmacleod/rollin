import type { ReactElement } from "react";
import { useMemo } from "react";

import type { PaletteGroup, PaletteRow, PaletteScope } from "./palette";
import { paletteView } from "./palette";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui";

function focusOnMount(input: HTMLInputElement | null): void {
  input?.focus();
}

const SCOPE_HINTS: Record<PaletteScope, string> = {
  characters: "Characters only. Delete the @ to search everything.",
  commands: "Commands only. Delete the > to search everything.",
  all: "Type @ for characters or > for commands.",
};

export function PaletteResults({
  rows,
  query,
  onQueryChange,
  onRun,
}: {
  rows: readonly PaletteRow[];
  query: string;
  onQueryChange: (query: string) => void;
  onRun: (row: PaletteRow) => void;
}): ReactElement {
  const view = useMemo(() => paletteView(rows, query), [rows, query]);
  const byValue = useMemo(() => new Map(rows.map((row) => [row.value, row])), [rows]);
  const groups = (["Presets", "Characters", "Commands"] as PaletteGroup[])
    .map((group) => ({ group, rows: view.rows.filter((row) => row.group === group) }))
    .filter((g) => g.rows.length > 0);

  return (
    <Command
      filter={false}
      query={query}
      onQueryChange={onQueryChange}
      onAction={(value) => {
        const row = byValue.get(value);
        if (row) onRun(row);
      }}
    >
      <CommandInput
        aria-label="Search presets, characters and commands"
        placeholder="Search presets, characters and commands"
        ref={focusOnMount}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        className="h-10 max-md:h-11 w-full rounded-control border border-ink-muted/75 bg-ink/5 px-space-3 text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
      />
      <p className="m-0 mt-space-2 px-space-1 text-xs text-ink-muted">{SCOPE_HINTS[view.scope]}</p>
      <CommandEmpty className="px-space-1 py-space-3 text-sm text-ink-muted">
        Nothing matches.
      </CommandEmpty>
      <CommandList className="mt-space-2 flex max-h-72 flex-col gap-space-1 overflow-y-auto">
        {groups.map(({ group, rows: items }) => (
          <CommandGroup key={group} className="flex flex-col">
            <CommandGroupLabel className="px-space-2 py-space-1 text-xs font-semibold text-ink">
              {group}
            </CommandGroupLabel>
            {items.map((row) => (
              <CommandItem
                key={row.value}
                value={row.value}
                label={row.label}
                disabled={row.disabled}
                className="flex min-h-9 max-md:min-h-11 items-center gap-space-3 rounded-control px-space-2 py-space-1 text-sm data-[highlighted]:bg-ink/5 data-[highlighted]:outline-2 data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-signal-ink aria-disabled:text-ink-muted"
              >
                <span className={group === "Commands" ? "" : "font-mono"}>{row.label}</span>
                {row.detail !== undefined && (
                  <span className="ml-auto truncate font-mono text-xs text-ink-muted">
                    {row.detail}
                  </span>
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}
