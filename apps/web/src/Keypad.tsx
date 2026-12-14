import { KEYPAD_DICE, type Key, press } from "./keypad.ts";
import { Button } from "./ui";

const KEY =
  "press inline-flex min-h-11 min-w-11 items-center justify-center sm-piece font-mono text-base text-ink active:bg-ink/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal-ink";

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
  const tap = (key: Key) => {
    onChange(press(formula, key, fresh));
  };
  const digit = (d: string) => (
    <Button
      key={d}
      type="button"
      className={KEY}
      onClick={() => {
        tap({ kind: "digit", digit: d });
      }}
    >
      {d}
    </Button>
  );
  return (
    <div
      role="group"
      aria-label="Dice keypad"
      className="flex w-full flex-col gap-space-1 md:max-w-md"
    >
      <div className="grid grid-cols-7 gap-space-1">
        {KEYPAD_DICE.map((sides) => (
          <Button
            key={sides}
            type="button"
            aria-label={`d${sides}`}
            className={`${KEY} px-0 text-sm`}
            onClick={() => {
              tap({ kind: "die", sides });
            }}
          >
            d{sides}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-6 gap-space-1">
        {["1", "2", "3"].map(digit)}
        <Button
          type="button"
          aria-label="plus"
          className={KEY}
          onClick={() => {
            tap({ kind: "op", op: "+" });
          }}
        >
          +
        </Button>
        <Button
          type="button"
          aria-label="kh, keep highest"
          className={`${KEY} text-sm`}
          onClick={() => {
            tap({ kind: "keep" });
          }}
        >
          kh
        </Button>
        <Button
          type="button"
          aria-label="backspace"
          className={KEY}
          onClick={() => {
            tap({ kind: "back" });
          }}
        >
          <svg
            viewBox="0 0 16 16"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
            className="inline-block shrink-0 align-middle"
          >
            <path d="M5.5 3.5H14V12.5H5.5L1.5 8Z" />
            <path d="M8 6 11 10M11 6 8 10" />
          </svg>
        </Button>
        {["4", "5", "6"].map(digit)}
        <Button
          type="button"
          aria-label="minus"
          className={KEY}
          onClick={() => {
            tap({ kind: "op", op: "-" });
          }}
        >
          −
        </Button>
        <Button
          type="button"
          aria-label="comma, another roll"
          className={KEY}
          onClick={() => {
            tap({ kind: "comma" });
          }}
        >
          ,
        </Button>
        <Button
          type="button"
          aria-label="all clear"
          className={KEY}
          onClick={() => {
            tap({ kind: "clear" });
          }}
        >
          C
        </Button>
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
