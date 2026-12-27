import type { ReactElement } from "react";

import { Icon } from "./Icon";
import { Button } from "./ui";

export function OddsButton({
  on,
  onHit,
  onToggle,
}: {
  on: boolean;
  onHit: boolean;
  onToggle: () => void;
}): ReactElement {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-pressed={on}
      data-on-hit={onHit ? "" : undefined}
      onClick={onToggle}
      className="odds-button"
    >
      <span className="odds-button-face">
        <Icon size={12}>
          <path d="M2 14V10M6 14V5M10 14V2M14 14V8" strokeWidth={2.5} />
        </Icon>
        Odds
      </span>
    </Button>
  );
}
