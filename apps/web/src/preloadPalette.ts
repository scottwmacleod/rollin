function loadPalette(): void {
  void import("./PaletteResults");
}

function whenIdle(): void {
  if ("requestIdleCallback" in globalThis) requestIdleCallback(loadPalette);
  else setTimeout(loadPalette, 1);
}

export function preloadPalette(): void {
  if (document.readyState === "complete") whenIdle();
  else addEventListener("load", whenIdle, { once: true });
}
