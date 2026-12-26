import type { Roll } from "@rollin/engine";
import { diceNodes } from "@rollin/engine";

import { capture } from "../../../vendor/base/tooling/analytics/sm-posthog.js";

const NAMING_ATTRIBUTES = [
  "alt",
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-label",
  "aria-labelledby",
  "data-said",
  "download",
  "id",
  "placeholder",
  "title",
  "value",
];

export const POSTHOG_OPTIONS = {
  mask_all_text: true,
  disable_surveys: true,
  autocapture: { element_attribute_ignorelist: NAMING_ATTRIBUTES },
  session_recording: {
    maskAllInputs: true,
    maskTextSelector: "*",
    maskAttributeFn: (name: string, value: string | null): string | null =>
      value !== null && NAMING_ATTRIBUTES.includes(name) ? "*" : value,
    blockSelector: "[role=tree], [data-earlier-roll], input[type=file]",
  },
};

export type RollSource = "input" | "preset" | "history";

export function diceStats(rolls: Roll[]): { dice: number; sides: number[] } {
  const groups = rolls.flatMap((roll) => diceNodes(roll.expr));
  return {
    dice: groups.reduce((sum, group) => sum + group.dice.length, 0),
    sides: [...new Set(groups.map((group) => group.sides))].sort((a, b) => a - b),
  };
}

export function captureRoll(rolls: Roll[], from: RollSource): void {
  capture("dice_rolled", { ...diceStats(rolls), from });
}
