import type { Mark } from "./breakdown";

export const OUTCOME_MARK = { success: "M3 8.5 6.5 12 13 4.5", failure: "M4 4 12 12M12 4 4 12" };

export const MARKS: Record<Mark, string> = {
  dropped: "text-ink-muted line-through opacity-60 after:sr-only after:content-['_dropped']",
  rerolled: "text-ink-muted line-through opacity-60 after:sr-only after:content-['_rerolled']",
  exploded: "after:sr-only after:content-['_exploded']",
};

export const MAX_SHOWN_DICE = 30;
