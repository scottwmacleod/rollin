import type { ReactElement } from "react";

import { countRender } from "./countRender";
import { EditButton } from "./EditButton";
import type { PresetEntry, PresetScope } from "./presets";
import { Button } from "./ui";

export function PresetPanel({
  presets,
  onRoll,
  onNew,
  onEdit,
}: {
  presets: PresetEntry[] | null;
  onRoll: (name: string) => void;
  onNew: () => void;
  onEdit: (name: string, scope: PresetScope) => void;
}): ReactElement {
  countRender("presets");
  const list = presets ?? [];
  return (
    <aside aria-labelledby="presets-heading" className="flex flex-col gap-space-3">
      <div className="flex items-center justify-between gap-space-2">
        <div className="flex min-w-0 items-baseline gap-space-2">
          <h2 id="presets-heading" className="m-0 text-sm font-semibold text-ink">
            Presets
          </h2>
          {presets !== null && list.length === 0 && (
            <span className="truncate text-xs text-ink-muted">No presets yet</span>
          )}
        </div>
        <Button type="button" onClick={onNew} variant="secondary" size="sm">
          New preset
        </Button>
      </div>
      {list.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-space-1 p-0">
          {list.map(({ name, formula, scope }) => (
            <li key={name} className="flex gap-space-1">
              <Button
                type="button"
                onClick={() => {
                  onRoll(name);
                }}
                className="press flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-control border border-ink-muted/75 bg-ground px-space-3 py-space-1 text-left hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink"
              >
                <span className="text-sm text-ink">{name}</span>
                <span className="max-w-full truncate font-mono text-xs text-ink-muted">
                  {formula}
                </span>
                {scope === "global" && <span className="text-xs text-ink-muted">global</span>}
              </Button>
              <EditButton
                label={`Edit ${name}`}
                onClick={() => {
                  onEdit(name, scope);
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
