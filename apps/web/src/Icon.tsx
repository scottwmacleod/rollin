import type { ReactElement, ReactNode } from "react";

export function Icon({
  size = 16,
  children,
}: {
  size?: number;
  children: ReactNode;
}): ReactElement {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="inline-block shrink-0 align-middle"
    >
      {children}
    </svg>
  );
}
