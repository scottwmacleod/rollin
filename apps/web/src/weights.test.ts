import { describe, expect, it } from "vitest";

const ALLOWED = new Set(["400", "600", "700"]);

const TOKEN_WEIGHT = [/font-weight:\s*(?<w>\d{3})\s*;/gu, /(?<![\w-])(?<w>\d{3}) \d+px\//gu];

async function offTokenWeights(file: string): Promise<string[]> {
  const text = await Bun.file(new URL(`../../../vendor/base/${file}`, import.meta.url)).text();
  const used = TOKEN_WEIGHT.flatMap((re) => [...text.matchAll(re)].map((m) => m.groups?.w));
  if (used.length === 0) return [`${file}: no weights found`];
  return used.filter((w) => !ALLOWED.has(w ?? "")).map((w) => `${file}: ${w}`);
}

describe("font weights", () => {
  it.each(["sm-core.css", "sm-ui.css"])("%s uses only regular, semibold and bold", async (file) => {
    expect.hasAssertions();
    const off = await offTokenWeights(file);
    expect(off).toStrictEqual([]);
  });
});
