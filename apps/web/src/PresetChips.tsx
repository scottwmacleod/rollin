import { countRender } from "./countRender";
import type { PresetEntry } from "./presets";
import { Button, Hint } from "./ui";

export function PresetChips({
  presets,
  onRoll,
}: {
  presets: PresetEntry[] | null;
  onRoll: (name: string) => void;
}) {
  countRender("presets");
  if (presets === null || presets.length === 0) return null;
  return (
    <ul
      aria-label="Preset shortcuts"
      className="m-0 flex list-none gap-space-2 overflow-x-auto p-0 py-space-1 md:py-space-2 scrollbar-thin"
    >
      {presets.map(({ name, formula }) => (
        <li key={name} className="shrink-0">
          <Hint text={formula} mono>
            <Button type="button" onClick={() => onRoll(name)} variant="outline">
              {name}
            </Button>
          </Hint>
        </li>
      ))}
    </ul>
  );
}
