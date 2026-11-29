import { useEffect, useMemo, useSyncExternalStore } from "react";

import type { SavedData, SavedState } from "./savedData";
import { createSavedData } from "./savedData";
import { openStorage } from "./storage";

export function useSavedData(): [SavedState, SavedData] {
  const saved = useMemo(() => createSavedData(), []);
  useEffect(() => saved.start(openStorage), [saved]);
  return [useSyncExternalStore(saved.subscribe, saved.state), saved];
}
