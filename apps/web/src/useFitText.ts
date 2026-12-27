import type { RefObject } from "react";
import { useLayoutEffect, useRef } from "react";

import { drawNewestRow } from "./useDrawWhenIdle";

const LARGEST = "1";
const BETWEEN = ["0.86", "0.74", "0.62", "0.52"];
const SMALLEST = "0.42";
const PIXELS_FOR_A_DIE = 1500;

const area = { pixels: Number.POSITIVE_INFINITY, tooTallAt: Number.POSITIVE_INFINITY };

function atRest(el: HTMLElement, measure: () => void): void {
  const moving = el.getAnimations({ subtree: true });
  const times = moving.map((animation) => animation.currentTime);
  for (const animation of moving) {
    animation.currentTime = animation.effect?.getComputedTiming().endTime ?? animation.currentTime;
  }
  measure();
  for (const [i, animation] of moving.entries()) {
    if (animation.playState !== "idle") animation.currentTime = times[i] ?? null;
  }
}

const fitsDown = (el: Element): boolean => el.scrollHeight <= el.clientHeight + 1;
const fitsAcross = (el: Element): boolean => el.scrollWidth <= el.clientWidth + 1;

function shrinkToFit(el: HTMLElement, holdDice: () => void): void {
  const rolls = [...el.querySelectorAll(".big-roll-one, .big-roll-dice")];
  const dice = el.querySelectorAll(".die").length;
  const fitsAcrossAll = (): boolean => fitsAcross(el) && rolls.every((roll) => fitsAcross(roll));
  const fitsAt = (step: string): boolean => {
    el.style.setProperty("--fit", step);
    return fitsDown(el) && fitsAcrossAll();
  };
  const isTooTall = (): boolean => {
    const tooTall = !fitsAt(SMALLEST) && !fitsDown(el);
    area.tooTallAt = tooTall ? dice : Number.POSITIVE_INFINITY;
    return tooTall;
  };
  if (dice >= Math.min(area.tooTallAt, area.pixels / PIXELS_FOR_A_DIE)) {
    holdDice();
    if (isTooTall()) return;
  }
  if (fitsAt(LARGEST)) return;
  holdDice();
  if (isTooTall() || !fitsAcrossAll()) return;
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

function fit(el: HTMLElement, holdDice = (): void => undefined): void {
  if (el.closest("[data-many]")) {
    holdDice();
    el.style.setProperty("--fit", SMALLEST);
    return;
  }
  if (el.querySelector("[data-moment]")) {
    atRest(el, () => {
      shrinkToFit(el, holdDice);
    });
  } else shrinkToFit(el, holdDice);
}

function fitThenLand(el: HTMLElement): void {
  const rolls = [...el.querySelectorAll(".big-roll-one")];
  fit(el, () => {
    for (const roll of rolls) roll.toggleAttribute("data-still", true);
  });
  const view = el.getBoundingClientRect();
  const landing = rolls.filter((roll) => {
    if (!roll.matches("[data-still]")) return false;
    const { top, bottom } = roll.getBoundingClientRect();
    return bottom >= view.top && top <= view.bottom;
  });
  for (const roll of landing) roll.toggleAttribute("data-still", false);
}

function sizeOf(around: Element): string {
  const { clientWidth, clientHeight } = around;
  area.pixels = clientWidth * clientHeight;
  return `${clientWidth} ${clientHeight}`;
}

export function useFitText(ref: RefObject<HTMLElement | null>, odds: boolean): void {
  useLayoutEffect(() => {
    const el = ref.current;
    const around = el?.closest("[data-roll-area]");
    if (el?.closest(".roll-arrive")) {
      if (around) drawNewestRow(around);
      fitThenLand(el);
    } else if (el) fit(el);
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
