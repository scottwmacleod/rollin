import type { ReactElement } from "react";

export function PaletteNotLoaded(): ReactElement {
  return (
    <p role="alert" className="m-0 text-sm text-ink">
      Couldn’t load the commands. Check your connection, then close this and try again.
    </p>
  );
}
