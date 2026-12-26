import type { ReactElement } from "react";

import { SmCredit } from "./SmCredit";
import { Button } from "./ui";

const EXAMPLES = ["1d20+5", "4d6kh3", "1d20+5, 2d6+3"];

export function EmptyLog({ onExample }: { onExample: (formula: string) => void }): ReactElement {
  return (
    <div className="flex flex-col gap-space-3 py-space-3 text-sm">
      <p className="m-0 text-ink-muted">Rolls will appear here.</p>
      <div className="flex flex-wrap items-center gap-space-2">
        <span className="text-ink">Try one:</span>
        {EXAMPLES.map((formula) => (
          <Button
            key={formula}
            type="button"
            variant="secondary"
            size="sm"
            aria-label={`Roll ${formula}`}
            className="font-mono"
            onClick={() => {
              onExample(formula);
            }}
          >
            {formula}
          </Button>
        ))}
      </div>
      <p className="m-0 max-w-120 text-ink-muted">
        2d6 rolls two six-sided dice, kh3 keeps the highest three, and a comma rolls more than one
        at once.
      </p>
      <p className="m-0">
        <SmCredit />
      </p>
    </div>
  );
}
