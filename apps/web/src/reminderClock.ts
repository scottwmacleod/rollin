import type { BackupState } from "./backup";
import { reminderAt } from "./backup";

const LONGEST_TIMER_MS = 2_147_483_647;

export interface ReminderClock {
  due: (state: BackupState, recheck: (change: () => object) => void) => boolean;
  stop: () => void;
}

export function reminderClock(now: () => number): ReminderClock {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
  };
  return {
    due: (state, recheck) => {
      stop();
      const at = reminderAt(state);
      if (at === null) return false;
      const wait = at - now();
      if (wait <= 0) return true;
      timer = setTimeout(
        () => {
          recheck(() => ({}));
        },
        Math.min(wait, LONGEST_TIMER_MS),
      );
      return false;
    },
    stop,
  };
}
