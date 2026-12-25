import type { ComponentProps, ReactElement } from "react";

import { paletteChunk } from "./paletteChunk";
import type { PaletteResults } from "./PaletteResults";

export function LoadedPalette({
  rows,
  query,
  onQueryChange,
  onRun,
}: ComponentProps<typeof PaletteResults>): ReactElement {
  return (
    <paletteChunk.Results rows={rows} query={query} onQueryChange={onQueryChange} onRun={onRun} />
  );
}
