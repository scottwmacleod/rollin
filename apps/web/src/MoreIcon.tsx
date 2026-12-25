import type { ReactElement } from "react";

import { Icon } from "./Icon";

export function MoreIcon(): ReactElement {
  return (
    <Icon>
      <circle cx="3.5" cy="8" r="0.75" fill="currentColor" />
      <circle cx="8" cy="8" r="0.75" fill="currentColor" />
      <circle cx="12.5" cy="8" r="0.75" fill="currentColor" />
    </Icon>
  );
}
