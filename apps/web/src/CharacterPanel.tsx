import type { Character, Roster } from "./characters";
import { characterTitle, sortedCharacters, sortedVars } from "./characters";
import { countRender } from "./countRender";
import { EditButton } from "./EditButton";
import { Button } from "./ui";

export function CharacterPanel({
  roster,
  active,
  onSwitch,
  onNew,
  onEdit,
  onNewVariable,
  onEditVariable,
}: {
  roster: Roster | null;
  active: Character | null;
  onSwitch: (name: string) => void;
  onNew: () => void;
  onEdit: (name: string) => void;
  onNewVariable: () => void;
  onEditVariable: (name: string) => void;
}) {
  countRender("characters");
  const list = roster === null ? [] : sortedCharacters(roster);
  const vars = active === null ? [] : sortedVars(active);
  return (
    <>
      <aside aria-labelledby="characters-heading" className="flex flex-col gap-space-3">
        <div className="flex items-center justify-between gap-space-2">
          <h2 id="characters-heading" className="m-0 text-sm font-semibold text-ink">
            Characters
          </h2>
          <Button
            type="button"
            disabled={roster === null}
            onClick={onNew}
            variant="secondary"
            size="sm"
          >
            New character
          </Button>
        </div>
        {roster === null && <div aria-hidden="true" className="min-h-11" />}
        {list.length > 0 && (
          <ul className="-m-space-1 flex max-h-56 list-none flex-col gap-space-1 overflow-y-auto p-space-1">
            {list.map((character) => (
              <li key={character.name} className="flex gap-space-1">
                <Button
                  type="button"
                  aria-pressed={character.name === roster?.active}
                  onClick={() => onSwitch(character.name)}
                  className="press flex min-h-11 min-w-0 flex-1 items-center gap-space-2 rounded-control border border-ink-muted/75 bg-ground px-space-3 py-space-1 text-left hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink aria-pressed:border-ink-muted/75 aria-pressed:bg-ink/5"
                >
                  <span className="truncate text-sm text-ink">{characterTitle(character)}</span>
                  {character.name === roster?.active && (
                    <span className="ml-auto text-xs text-ink-muted">active</span>
                  )}
                </Button>
                <EditButton
                  label={`Edit ${characterTitle(character)}`}
                  onClick={() => onEdit(character.name)}
                />
              </li>
            ))}
          </ul>
        )}
      </aside>

      <aside aria-labelledby="variables-heading" className="flex flex-col gap-space-3">
        <div className="flex items-center justify-between gap-space-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-space-2">
            <h2
              id="variables-heading"
              className="m-0 min-w-0 truncate text-sm font-semibold text-ink"
            >
              Variables{active === null ? "" : ` · ${characterTitle(active)}`}
            </h2>
            {vars.length === 0 && <span className="text-xs text-ink-muted">No variables yet</span>}
          </div>
          <Button
            type="button"
            disabled={active === null}
            onClick={onNewVariable}
            variant="secondary"
            size="sm"
          >
            New variable
          </Button>
        </div>
        {vars.length > 0 && (
          <ul className="-m-space-1 flex max-h-56 list-none flex-col gap-space-1 overflow-y-auto p-space-1">
            {vars.map(([name, value]) => (
              <li key={name} className="flex gap-space-1">
                <span className="press flex min-h-11 min-w-0 flex-1 items-center justify-between gap-space-2 rounded-control border border-line bg-ground px-space-3 py-space-1 text-sm">
                  <span className="truncate text-ink">@{name}</span>
                  <span className="text-ink">{value}</span>
                </span>
                <EditButton label={`Edit @${name}`} onClick={() => onEditVariable(name)} />
              </li>
            ))}
          </ul>
        )}
      </aside>
    </>
  );
}
