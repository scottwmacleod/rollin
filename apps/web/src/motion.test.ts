import { describe, expect, it } from "vitest";

const file = (path: string) => Bun.file(new URL(path, import.meta.url));

describe("motion", () => {
  it("a new roll only fades in, so nothing moves under the player's eye", async () => {
    expect.hasAssertions();
    const css = await file("./index.css").text();
    const keyframes = /@keyframes roll-arrive\s*\{(?<body>[^}]*\})/u.exec(css)?.groups?.body;
    expect(keyframes).toContain("opacity");
    expect(keyframes).not.toContain("transform");
  });

  it.each(["./index.css", "../../../vendor/base/sm-ui.css"])(
    "%s eases with the shared curve, never the browser's default ease-out",
    async (path) => {
      expect.hasAssertions();
      const css = await file(path).text();
      expect(css).not.toMatch(/\d+ms ease-out/u);
    },
  );

  it("a roll made from the keyboard arrives without the fade, keeping only its tint", async () => {
    expect.hasAssertions();
    const css = await file("./index.css").text();
    expect(css).toMatch(
      /\[data-modality="keyboard"\] \.roll-arrive\s*\{\s*animation:\s*none;?\s*\}/u,
    );
  });

  it("a dialog opened from a shortcut key appears at once", async () => {
    expect.hasAssertions();
    const css = await file("./index.css").text();
    expect(css).toMatch(
      /\[data-modality="keyboard"\] :is\(\.dialog-pop, \.scrim\)\s*\{\s*transition:\s*none;?\s*\}/u,
    );
  });

  it("dialogs fade and scale in from the centre, and leave faster than they arrive", async () => {
    expect.hasAssertions();
    const css = await file("./index.css").text();
    expect(css).toMatch(
      /\.dialog-pop \{\s*transform-origin: center;\s*transition:\s*opacity 200ms var\(--sm-ease-out\),\s*scale 200ms var\(--sm-ease-out\);/u,
    );
    expect(css).toMatch(
      /:is\(\.pop, \.dialog-pop, \.hint\):is\(\[data-starting-style\], \[data-ending-style\]\)\s*\{[^}]*opacity:\s*0;[^}]*scale:\s*0\.97/u,
    );
    expect(css).toMatch(/\.dialog-pop\[data-ending-style\]\s*\{\s*transition-duration:\s*150ms/u);
  });

  it("button hovers in the shared UI layer only apply to a real mouse, so a tap never leaves one stuck", async () => {
    expect.hasAssertions();
    const css = await file("../../../vendor/base/sm-ui.css").text();
    const hovers = css.split("\n").filter((line) => line.includes(":hover"));
    expect(hovers.length).toBeGreaterThan(0);
    const gated = [...css.matchAll(/@media \(hover: hover\) and \(pointer: fine\) \{[^@]*/gu)]
      .map(([block]) => block)
      .join("");
    for (const line of hovers) expect(gated).toContain(line.trim());
  });
});
