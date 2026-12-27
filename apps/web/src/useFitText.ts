import type { RefObject } from "react";
import { useLayoutEffect, useRef } from "react";

const LARGEST = "1";
const BETWEEN = ["0.86", "0.74", "0.62", "0.52"];
const SMALLEST = "0.42";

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
  const rolls = [...el.querySelectorAll(".big-roll-one, .big-roll-dice")];
  const fitsAt = (step: string): boolean => {
    el.style.setProperty("--fit", step);
    return (
      el.scrollHeight <= el.clientHeight + 1 &&
      fitsAcross(el) &&
      rolls.every((roll) => fitsAcross(roll))
    );
  };
  if (fitsAt(LARGEST) || !fitsAt(SMALLEST)) return;
  let largest = SMALLEST;
  let left = BETWEEN;
  while (left.length > 0) {
    const middle = Math.floor(left.length / 2);
    const step = left[middle] ?? SMALLEST;
    if (fitsAt(step)) {
      largest = step;
      left = left.slice(0, middle);
    } else left = left.slice(middle + 1);
  }
  el.style.setProperty("--fit", largest);
}

function fit(el: HTMLElement): void {
  if (el.closest("[data-many]")) {
    el.style.setProperty("--fit", SMALLEST);
    return;
  }
  if (el.querySelector("[data-moment]")) {
    atRest(el, () => {
      shrinkToFit(el);
    });
  } else shrinkToFit(el);
}

const sizeOf = (el: Element): string => `${el.clientWidth} ${el.clientHeight}`;

export function useFitText(ref: RefObject<HTMLElement | null>, odds: boolean): void {
  useLayoutEffect(() => {
    const el = ref.current;
    const around = el?.closest("[data-roll-area]");
    if (el) fit(el);
    let fitted = around ? sizeOf(around) : "";
    const observer = new ResizeObserver(() => {
      if (!el || !around || sizeOf(around) === fitted) return;
      fitted = sizeOf(around);
      fit(el);
    });
    if (around) observer.observe(around);
    return () => {
      observer.disconnect();
    };
  }, [ref]);

  const fittedWith = useRef(odds);
  useLayoutEffect(() => {
    if (!ref.current || fittedWith.current === odds) return;
    fittedWith.current = odds;
    fit(ref.current);
  }, [ref, odds]);
}
