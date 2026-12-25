import { Button as UiButton } from "@ui-sdk/react/button";
import type { ComponentProps, ReactElement } from "react";
import { createElement } from "react";

import { buttonVariants, cn } from "./variants";
import type { ButtonVariants } from "./variants";

type ButtonProps = Omit<ComponentProps<typeof UiButton>, "className"> &
  ButtonVariants & { className?: string };

export function Button({ variant, size, className, ...props }: ButtonProps): ReactElement {
  const look =
    variant === undefined && size === undefined ? undefined : buttonVariants({ variant, size });
  return createElement(UiButton, { ...props, className: cn(look, className) });
}
