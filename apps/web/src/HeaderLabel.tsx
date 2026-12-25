import type { ReactNode } from "react";

import { Icon } from "./Icon";
import { SMALL, useMedia } from "./useMedia";

export const HEADER_ICON_BUTTON = "max-[600px]:w-11 max-[600px]:justify-center max-[600px]:px-0";

export function HeaderLabel({
  label,
  hint,
  icon,
}: {
  label: string;
  hint: string | null;
  icon: ReactNode;
}) {
  const small = useMedia(SMALL);
  if (small) {
    return (
      <>
        {icon}
        <span className="sr-only">{label}</span>
      </>
    );
  }
  return (
    <>
      {label}
      {hint !== null && <span className="text-ink-muted">{hint}</span>}
    </>
  );
}

export const SearchIcon = () => (
  <Icon>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5 14 14" />
  </Icon>
);

export const SettingsIcon = () => (
  <Icon>
    <path d="M2 5h1.75M7.25 5H14M2 11h6.75M12.25 11H14" />
    <circle cx="5.5" cy="5" r="1.75" />
    <circle cx="10.5" cy="11" r="1.75" />
  </Icon>
);
