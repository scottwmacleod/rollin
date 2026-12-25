import type { Entry } from "./Result";

export const entryValue = (entry: Entry): string => `entry-${entry.id}`;
