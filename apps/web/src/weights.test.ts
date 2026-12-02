import { describe, expect, it } from "vitest";

const ALLOWED = new Set(["400", "600", "800"]);

const TOKEN_WEIGHT = [
  /font-weight:\s*(?<w>\d{3})\s*;/gu,
  /(?<![\w-])(?<w>\d{3}) \d+px\//gu,
  /"fontWeight":\s*(?<w>\d{3})/gu,
];
const UTILITY_WEIGHT = /(?<![\w-])font-(?:thin|extralight|light|medium|bold|black)(?![\w-])/gu;

async function offTokenWeights(file: string): Promise<string[]> {
  const text = await Bun.file(new URL(`../../../vendor/base/${file}`, import.meta.url)).text();
  const used = TOKEN_WEIGHT.flatMap((re) => [...text.matchAll(re)].map((m) => m.groups?.w));
  if (used.length === 0) return [`${file}: no weights found`];
  return used.filter((w) => !ALLOWED.has(w ?? "")).map((w) => `${file}: ${w}`);
}

async function offUtilities(): Promise<string[]> {
  const found: string[] = [];
  const glob = new Bun.Glob("**/*.{ts,tsx}");
  for await (const f of glob.scan({ cwd: import.meta.dirname })) {
    if (!/\.test\.tsx?$/u.test(f)) {
      const text = await Bun.file(new URL(f, import.meta.url)).text();
      found.push(...[...text.matchAll(UTILITY_WEIGHT)].map((m) => `${f}: ${m[0]}`));
    }
  }
  return found;
}

describe("font weights", () => {
  it.each(["sm-core.css", "sm-tailwind.css", "sm-ui.css", "tokens.json"])(
    "%s uses only regular, semibold and extra bold",
    async (file) => {
      expect.hasAssertions();
      const off = await offTokenWeights(file);
      expect(off).toStrictEqual([]);
    },
  );

  it("components use only font-normal, font-semibold or font-extrabold", async () => {
    expect.hasAssertions();
    const off = await offUtilities();
    expect(off).toStrictEqual([]);
  });
});
