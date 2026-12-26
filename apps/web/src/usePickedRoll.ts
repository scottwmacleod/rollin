import { useState } from "react";

import type { Entry } from "./Result";

export interface Rolled {
  id: number | null;
}

interface Picked {
  value: string | null;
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
  const find = (value: string | null) =>
    entries.slice(0, -1).find((entry) => entryValue(entry) === value);
  const show = (value: string | null) => {
    setPicked({ value, during: rolled });
  };
  return {
    older: current ? find(current.value) : undefined,
    arriving: current === null && entries.at(-1)?.id === rolled?.id,
    pick: (value) => {
      show(find(value) ? value : null);
    },
    unpick: () => {
      show(null);
    },
  };
}
