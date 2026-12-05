import { Button as UiButton } from "@ui-sdk/react/button";
import type { ComponentProps, ReactElement } from "react";
import { createElement } from "react";

import { buttonVariants, cn } from "./variants";
import type { ButtonVariants } from "./variants";

type ButtonProps = ComponentProps<typeof UiButton> & ButtonVariants;

export function Button({ variant, size, className, ...props }: ButtonProps): ReactElement {
  if (variant === undefined && size === undefined) {
    return createElement(UiButton, { ...props, className });
  }
  const look = buttonVariants({ variant, size });
  return createElement(UiButton, {
    ...props,
    className:
      typeof className === "function" ? (state) => cn(look, className(state)) : cn(look, className),
  });
}
