import { lazy } from "react";
import type { ComponentType } from "react";

import { captureException } from "../../../vendor/base/tooling/analytics/sm-posthog.js";
import { PaletteNotLoaded } from "./PaletteNotLoaded";
import type { PaletteResults } from "./PaletteResults";

type Results = ComponentType<Parameters<typeof PaletteResults>[0]>;

const last: { loaded: Results | null; failed: boolean } = { loaded: null, failed: false };

export async function loadPalette(): Promise<{ default: Results }> {
  last.failed = false;
  try {
    const chunk = await import("./PaletteResults");
    last.loaded = chunk.PaletteResults;
    return { default: chunk.PaletteResults };
  } catch (error) {
    captureException(error);
    last.failed = true;
    return { default: PaletteNotLoaded };
  }
}

const palette = { Lazy: lazy(loadPalette) };

export const paletteChunk = {
  get Results(): Results {
    return last.loaded ?? palette.Lazy;
  },
};

export function retryPalette(): void {
  if (last.failed) palette.Lazy = lazy(loadPalette);
}
