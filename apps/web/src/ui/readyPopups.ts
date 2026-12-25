import { tooltip } from "@ui-sdk/core/tooltip";

export function readyPopups(): void {
  queueMicrotask(() => {
    tooltip({ id: "ready-popups", open: false });
  });
}
