import { describe, expect, it } from "vitest";

import { dragOffset, shouldClose } from "./swipeClose";

describe("shouldClose", () => {
  const width = 300;

  it("closes past a third of the width", () => {
    expect(shouldClose(-101, width, 0)).toBe(true);
    expect(shouldClose(-99, width, 0)).toBe(false);
  });

  it("closes on a quick flick left from any distance", () => {
    expect(shouldClose(-20, width, -0.8)).toBe(true);
    expect(shouldClose(-20, width, -0.12)).toBe(true);
    expect(shouldClose(-20, width, -0.05)).toBe(false);
  });

  it("never closes on no movement or a move right", () => {
    expect(shouldClose(0, width, -2)).toBe(false);
    expect(shouldClose(50, width, 2)).toBe(false);
  });
});

describe("where the slide-over sits while dragged", () => {
  it("follows the finger 1:1 towards closing", () => {
    expect(dragOffset(-80)).toBe(-80);
  });

  it("gives way less and less the further it is pulled the wrong way", () => {
    expect(dragOffset(0)).toBe(0);
    const near = dragOffset(20);
    const far = dragOffset(200);
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(20);
    expect(far).toBeLessThan(40);
    expect(far - dragOffset(180)).toBeLessThan(near - dragOffset(0));
  });
});
