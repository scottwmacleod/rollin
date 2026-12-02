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
});
