import type { ReactElement } from "react";

export function SmCredit(): ReactElement {
  return (
    <a
      href="https://scottmacleod.co"
      target="_blank"
      rel="noopener noreferrer"
      className="sm-credit"
    >
      shipped by{" "}
      <span className="sm-mark">
        sm
        <span className="sm-cursor" aria-hidden="true" />
      </span>
    </a>
  );
}
