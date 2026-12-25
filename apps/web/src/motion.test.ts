import { describe, expect, it } from "vitest";

const file = (path: string) => Bun.file(new URL(path, import.meta.url));

describe("motion", () => {
  it("a new roll only fades in, so nothing moves under the player's eye", async () => {
    expect.hasAssertions();
    const css = await file("./index.css").text();
    const keyframes = /@keyframes roll-arrive\s*\{(?<body>(?:[^{}]*\{[^{}]*\})*)/u.exec(css)?.groups
      ?.body;
    expect(keyframes).toContain("opacity");
    expect(keyframes).not.toMatch(/transform|translate|scale|rotate/u);
  });

  it.each(["./index.css", "../../../vendor/base/sm-ui.css"])(
    "%s eases with the shared curve, never a browser default",
    async (path) => {
      expect.hasAssertions();
      const css = await file(path).text();
      expect(css).not.toMatch(/(?<![\w-])(?:ease(?:-in)?(?:-out)?|linear)(?![\w(-])/u);
    },
  );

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
    const gated = /@media \(hover: hover\) and \(pointer: fine\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/gu;
    expect(css.match(gated)?.join("")).toContain(":hover");
    expect(css.replaceAll(gated, "")).not.toContain(":hover");
  });
});
