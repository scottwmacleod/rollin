import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { ReactElement } from "react";

const HINT_DELAY_MS = 500;

export function Hint({
  text,
  names = false,
  mono = false,
  children,
}: {
  text: string;
  names?: boolean;
  mono?: boolean;
  children: ReactElement;
}): ReactElement {
  return (
    <Tooltip delay={HINT_DELAY_MS} type={names ? "label" : "description"}>
      <TooltipTrigger render={children} />
      <TooltipContent
        className={`hint rounded-control border border-line bg-ground px-space-2 py-space-1 text-xs text-ink ${mono ? "font-mono" : "font-sans"}`}
      >
        {text}
      </TooltipContent>
    </Tooltip>
  );
}
