import type { Roll } from "@rollin/engine";
import { diceNodes } from "@rollin/engine";
import { useSyncExternalStore } from "react";

import { capture, flag, onFlags } from "../../../vendor/base/tooling/analytics/sm-posthog.js";

export function useFlag(key: string): string | boolean | undefined {
  return useSyncExternalStore(onFlags, () => flag(key));
}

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
