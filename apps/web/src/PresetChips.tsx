import type { Character } from "./characters";
import { sortedVars } from "./characters";
import { countRender } from "./countRender";
import type { PresetEntry } from "./presets";
import { Button } from "./ui";

export function PresetChips({
  presets,
  active,
  onRoll,
  onNew,
  onEditVariable,
}: {
  presets: PresetEntry[] | null;
  active: Character | null;
  onRoll: (name: string) => void;
  onNew: () => void;
  onEditVariable: (name: string) => void;
}) {
  countRender("presets");
  if (presets === null) return <div aria-hidden="true" className="shortcuts-space" />;
  const vars = active === null ? [] : sortedVars(active);
  return (
    <div
      data-shortcuts=""
      data-empty={presets.length + vars.length === 0 ? "" : undefined}
      className="shortcuts gap-space-4 py-space-1 scrollbar-thin"
    >
      <ul
        aria-label="Preset shortcuts"
        className="shortcuts-presets m-0 flex list-none gap-space-2 p-0 scrollbar-thin"
      >
        {presets.map(({ name, formula }) => (
          <li key={name} className="shrink-0">
            <Button
              type="button"
              onClick={() => {
                onRoll(name);
              }}
              className="shortcut press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink border-ink-muted/75 bg-ground hover:bg-ink/5"
            >
              <span className="max-w-full truncate text-sm font-semibold text-ink">{name} </span>
              <span className="max-w-full truncate font-mono text-xs text-ink-muted">
                {formula}
              </span>
            </Button>
          </li>
        ))}
        <li className="shrink-0">
          <Button
            type="button"
            onClick={onNew}
            className="shortcut press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink border-dashed border-ink-muted/75 bg-ground hover:bg-ink/5"
          >
            <span className="text-sm font-semibold text-ink-muted">New preset</span>
          </Button>
        </li>
      </ul>
      {vars.length > 0 && (
        <ul
          aria-label="Variable shortcuts"
          className="shortcuts-variables m-0 flex list-none items-center gap-space-2 p-0 scrollbar-thin"
        >
          {vars.map(([name, value]) => (
            <li key={name} className="shrink-0">
              <Button
                type="button"
                aria-label={`Edit @${name} ${value}`}
                onClick={() => {
                  onEditVariable(name);
                }}
                variant="secondary"
                className="font-mono"
              >
                <span className="font-normal text-ink-muted">@{name} </span>
                {value}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
