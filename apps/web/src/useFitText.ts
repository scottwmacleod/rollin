import type { RefObject } from "react";
import { useLayoutEffect } from "react";

const STEPS = ["1", "0.86", "0.74", "0.62", "0.52", "0.42"];

function fit(el: HTMLElement): void {
  for (const step of STEPS) {
    el.style.setProperty("--fit", step);
    const fits = el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
    if (fits) return;
  }
}

export function useFitText(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const el = ref.current;
    const around = el?.closest("[data-roll-area]");
    const observer = new ResizeObserver(() => {
      if (el) fit(el);
    });
    if (el) fit(el);
    if (around) observer.observe(around);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
}
