type Modality = "keyboard" | "pointer";

const MODALITY_BY_EVENT: Record<string, Modality> = {
  keydown: "keyboard",
  pointerdown: "pointer",
};

export function trackModality(target: EventTarget, root: { dataset: DOMStringMap }): () => void {
  const listen = (event: Event) => {
    root.dataset.modality = MODALITY_BY_EVENT[event.type];
  };
  for (const type of Object.keys(MODALITY_BY_EVENT)) {
    target.addEventListener(type, listen, { capture: true, passive: true });
  }
  return () => {
    for (const type of Object.keys(MODALITY_BY_EVENT)) {
      target.removeEventListener(type, listen, { capture: true });
    }
  };
}
