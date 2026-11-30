import { Button as UiButton } from "@ui-sdk/react/button";
import type { ComponentProps, ReactElement } from "react";
import { createElement } from "react";

type ButtonProps = ComponentProps<typeof UiButton> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "lg" | "md" | "sm" | "icon-lg" | "icon" | "icon-sm";
};

export function Button({ variant, size, ...props }: ButtonProps): ReactElement {
  if (variant === undefined && size === undefined) return createElement(UiButton, props);
  const look = { "data-variant": variant ?? "secondary", "data-size": size ?? "md" };
  return createElement(UiButton, { ...props, ...look });
}
