import { loadPalette } from "./paletteChunk";

function load(): void {
  void loadPalette();
}

function whenIdle(): void {
  if ("requestIdleCallback" in globalThis) requestIdleCallback(load);
  else setTimeout(load, 1);
}

export function preloadPalette(): void {
  if (document.readyState === "complete") whenIdle();
  else addEventListener("load", whenIdle, { once: true });
}
