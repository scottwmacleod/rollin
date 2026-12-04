import { useEffect, useMemo, useSyncExternalStore } from "react";

import { firstVisitRoster } from "./sample";
import type { SavedData, SavedState } from "./savedData";
import { createSavedData } from "./savedData";
import { openStorage } from "./storage";

export function useSavedData(): [SavedState, SavedData] {
  const saved = useMemo(() => createSavedData(Date.now, firstVisitRoster()), []);
  useEffect(() => saved.start(openStorage), [saved]);
  return [useSyncExternalStore(saved.subscribe, saved.state), saved];
}
