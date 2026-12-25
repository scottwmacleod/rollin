import type { RefObject } from "react";
import { useLayoutEffect } from "react";

const STEPS = ["1", "0.86", "0.74", "0.62", "0.52", "0.42"];

function atRest(el: HTMLElement, measure: () => void): void {
  const moving = el.getAnimations({ subtree: true });
  const times = moving.map((animation) => animation.currentTime);
  for (const animation of moving) {
    animation.currentTime = animation.effect?.getComputedTiming().endTime ?? animation.currentTime;
  }
  measure();
  for (const [i, animation] of moving.entries()) animation.currentTime = times[i] ?? null;
}

const fitsAcross = (el: Element): boolean => el.scrollWidth <= el.clientWidth + 1;

function shrinkToFit(el: HTMLElement): void {
  const rolls = [...el.querySelectorAll(".big-roll-one")];
  for (const step of STEPS) {
    el.style.setProperty("--fit", step);
    const fits =
      el.scrollHeight <= el.clientHeight + 1 &&
      fitsAcross(el) &&
      rolls.every((roll) => fitsAcross(roll));
    if (fits) return;
  }
}

function fit(el: HTMLElement): void {
  atRest(el, () => {
    shrinkToFit(el);
  });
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
