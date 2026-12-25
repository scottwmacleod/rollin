import { describe, expect, it } from "vitest";

import { trackModality } from "./modality";

function setup() {
  const target = new EventTarget();
  const root = { dataset: {} as DOMStringMap };
  const stop = trackModality(target, root);
  return { target, root, stop };
}

describe("telling keyboard use from pointer use", () => {
  it("marks the page as keyboard-driven after a key press", () => {
    const { target, root, stop } = setup();
    target.dispatchEvent(new Event("keydown"));
    expect(root.dataset.modality).toBe("keyboard");
    stop();
  });

  it("marks it pointer-driven again after a tap or click", () => {
    const { target, root, stop } = setup();
    target.dispatchEvent(new Event("keydown"));
    target.dispatchEvent(new Event("pointerdown"));
    expect(root.dataset.modality).toBe("pointer");
    stop();
  });

  it("stops listening once stopped", () => {
    const { target, root, stop } = setup();
    stop();
    target.dispatchEvent(new Event("keydown"));
    expect(root.dataset.modality).toBeUndefined();
  });
});
