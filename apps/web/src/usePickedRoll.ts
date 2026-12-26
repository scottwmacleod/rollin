import { useState } from "react";

import type { Entry } from "./Result";

export interface Rolled {
  id: number | null;
}

interface Picked {
  report: Entry["report"] | null;
  during: Rolled | null;
}

interface PickedRoll {
  older: Entry | undefined;
  arriving: boolean;
  pick: (value: string) => void;
  unpick: () => void;
}

export const entryValue = (entry: Entry): string => `entry-${entry.id}`;

export function usePickedRoll(entries: Entry[], rolled: Rolled | null): PickedRoll {
  const [picked, setPicked] = useState<Picked | null>(null);
  const current = picked?.during === rolled ? picked : null;
  const earlier = entries.slice(0, -1);
  const show = (report: Picked["report"]) => {
    setPicked({ report, during: rolled });
  };
  return {
    older: current ? earlier.find((entry) => entry.report === current.report) : undefined,
    arriving: current === null && entries.at(-1)?.id === rolled?.id,
    pick: (value) => {
      show(earlier.find((entry) => entryValue(entry) === value)?.report ?? null);
    },
    unpick: () => {
      show(null);
    },
  };
}
