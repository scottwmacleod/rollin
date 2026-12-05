import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";

export const buttonVariants = cva("cn-button", {
  variants: {
    variant: {
      primary: "cn-button-variant-primary",
      secondary: "cn-button-variant-secondary",
      outline: "cn-button-variant-outline",
      ghost: "cn-button-variant-ghost",
      destructive: "cn-button-variant-destructive",
    },
    size: {
      lg: "cn-button-size-lg",
      md: "",
      sm: "cn-button-size-sm",
      "icon-lg": "cn-button-size-icon-lg",
      icon: "cn-button-size-icon",
      "icon-sm": "cn-button-size-icon-sm",
    },
  },
  defaultVariants: { variant: "secondary", size: "md" },
});

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export { cx as cn } from "class-variance-authority";
