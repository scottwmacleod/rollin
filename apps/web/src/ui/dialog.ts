import { Dialog as UiDialog } from "@ui-sdk/react/dialog";
import type { ComponentProps, ReactElement } from "react";
import { createElement, useLayoutEffect, useState } from "react";

import { coverLog, isLogWorthCovering, ROLL_LOG } from "./coverLog";

const LEFT_TO_COVER_LOG = [ROLL_LOG];

export function Dialog(props: ComponentProps<typeof UiDialog>): ReactElement {
  const isOpen = props.open === true;
  const [last, setLast] = useState({ isOpen: false, covers: false });
  if (last.isOpen !== isOpen) {
    setLast({ isOpen, covers: isOpen ? isLogWorthCovering() : last.covers });
  }
  const { covers } = last;
  useLayoutEffect(() => (isOpen && covers ? coverLog() : undefined), [isOpen, covers]);
  return createElement(UiDialog, {
    ...props,
    persistentElements: covers ? LEFT_TO_COVER_LOG : undefined,
  });
}
