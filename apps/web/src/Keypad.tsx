import type { ReactNode } from "react";

import { Icon } from "./Icon";
import { KEYPAD_DICE, type Key, press } from "./keypad.ts";
import { Button } from "./ui";

const KEY_FACE =
  "press inline-flex min-h-11 items-center justify-center sm-piece font-mono text-base text-ink active:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink";
const KEY = `${KEY_FACE} min-w-11`;

export function Keypad({
  formula,
  fresh,
  onChange,
  onRoll,
}: {
  formula: string;
  fresh: boolean;
  onChange: (formula: string) => void;
  onRoll: () => void;
}) {
  const button = (
    key: Key,
    face: ReactNode,
    { label, className = KEY }: { label: string; className?: string },
  ) => (
    <Button
      key={label}
      type="button"
      aria-label={label === face ? undefined : label}
      className={className}
      onClick={() => {
        onChange(press(formula, key, fresh));
      }}
    >
      {face}
    </Button>
  );
  const digit = (d: string) => button({ kind: "digit", digit: d }, d, { label: d });
  return (
    <div
      role="group"
      aria-label="Dice keypad"
      className="flex w-full flex-col gap-space-1 md:max-w-md"
    >
      <div className="grid grid-cols-7 gap-space-1">
        {KEYPAD_DICE.map((sides) =>
          button({ kind: "die", sides }, `d${sides}`, {
            label: `d${sides}`,
            className: `${KEY_FACE} min-w-0 px-0 text-sm`,
          }),
        )}
      </div>
      <div className="grid grid-cols-6 gap-space-1">
        {["1", "2", "3"].map(digit)}
        {button({ kind: "op", op: "+" }, "+", { label: "plus" })}
        {button({ kind: "keep" }, "kh", {
          label: "kh, keep highest",
          className: `${KEY} text-sm`,
        })}
        {button(
          { kind: "back" },
          <Icon size={20}>
            <path d="M5.5 3.5H14V12.5H5.5L1.5 8Z" />
            <path d="M8 6 11 10M11 6 8 10" />
          </Icon>,
          { label: "backspace" },
        )}
        {["4", "5", "6"].map(digit)}
        {button({ kind: "op", op: "-" }, "−", { label: "minus" })}
        {button({ kind: "comma" }, ",", { label: "comma, another roll" })}
        {button({ kind: "clear" }, "C", { label: "all clear" })}
        {["7", "8", "9", "0"].map(digit)}
        <Button
          type="button"
          onClick={onRoll}
          variant="primary"
          className="col-span-2 min-h-11 text-base"
        >
          Roll
        </Button>
      </div>
    </div>
  );
}
