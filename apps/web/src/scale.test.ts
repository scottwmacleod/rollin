// @vitest-environment node

import { describe, expect, it } from "vitest";

const ROOT = new URL("../", import.meta.url);
const COLOURS = ["ground", "ink", "ink-muted", "line", "signal-ink"];
const TYPE_SCALE = new Set(["xs", "sm", "base", "2xl"]);
const SPACED =
  /(?<![\w-])-?(?:p[xytblrse]?|m[xytblrse]?|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left)-(?<value>\d+(?:\.\d+)?|\[[^\]]*\])(?![\w./])/gu;
const SIZED =
  /(?<![\w-])text-(?<value>xs|sm|base|lg|\d?xl|display(?:-xl)?|heading|title|subhead|label|lead|body(?:-sm)?|ui(?:-[a-z]+)?|\[[^\]]*\]|\([^)]*\))(?![\w-])/gu;
const FLAT =
  /(?<![\w-])(?:(?:drop-|inset-)?shadow(?:-[\w/.[\]]+)?|rounded(?!-(?:control|surface|full)(?![\w-]))(?:-[\w.[\]%()-]+)?)(?![\w-])/gu;
const QUOTED = /"[^"\n]*"|`[^`]*`/gu;
const WEIGHT =
  /(?<![\w-])font-(?:thin|extralight|light|medium|extrabold|black|\[[^\]]*\])(?![\w-])/gu;
const COLOUR_PREFIX =
  "(?:bg|text|border(?:-[xytblrse])?|outline|ring|inset-ring|fill|stroke|divide|decoration|caret|accent)";
const COLOUR_LITERAL = /#[\dA-Fa-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(|gradient/gu;
const LOGO_RULE = /\.wordmark-cursor \{[^}]*\}/u;
const EDGE_FADE_MASK = /mask-image:[^;]*;/gu;
const THEME = /@theme inline \{(?<body>[^}]*--color-\*: initial;[^}]*)\}/u;

async function read(file: string): Promise<string> {
  const text = await Bun.file(new URL(file, ROOT)).text();
  return text.replace(LOGO_RULE, "").replaceAll(EDGE_FADE_MASK, "");
}

async function sources(): Promise<string[]> {
  const files = await Array.fromAsync(
    new Bun.Glob("src/**/*.{ts,tsx}").scan({ cwd: ROOT.pathname }),
  );
  return files.filter((file) => !/\.test\.tsx?$/u.test(file));
}

async function matches(
  files: string[],
  pattern: RegExp,
  keep: (value: string) => boolean,
): Promise<string[]> {
  const texts = await Promise.all(files.map(async (file) => [file, await read(file)] as const));
  return texts.flatMap(([file, text]) =>
    [...text.matchAll(pattern)]
      .filter((match) => keep(match.groups?.value ?? match[0]))
      .map((match) => `${file}: ${match[0]}`),
  );
}

async function markup(): Promise<string[]> {
  return [...(await sources()), "index.html"];
}

async function themeColours(): Promise<string[]> {
  const body = THEME.exec(await read("src/index.css"))?.groups?.body ?? "";
  return [...body.matchAll(/--color-(?<name>[\w-]+):/gu)].map((match) => match.groups?.name ?? "");
}

async function otherBrandColours(): Promise<string> {
  const core = await read("../../vendor/base/sm-core.css");
  const names = [...core.matchAll(/--sm-(?<name>[\w-]+):\s*(?:#|rgba)/gu)].map(
    (match) => match.groups?.name ?? "",
  );
  return [...new Set(names)].filter((name) => !COLOURS.includes(name)).join("|");
}

async function offPaletteUses(): Promise<string[]> {
  const others = await otherBrandColours();
  const classes = new RegExp(`(?<![\\w-])${COLOUR_PREFIX}-(?:${others})(?![\\w-])`, "gu");
  const variables = new RegExp(`var\\(--sm-(?:${others})\\)`, "gu");
  const all = [...(await markup()), "src/index.css"];
  return [
    ...(await matches(all, classes, () => true)),
    ...(await matches(all, variables, () => true)),
  ];
}

async function colourLiterals(): Promise<string[]> {
  return matches([...(await sources()), "src/index.css"], COLOUR_LITERAL, () => true);
}

describe("one spacing scale", () => {
  it("spaces only with the sm spacing tokens, never a raw step", async () => {
    expect.hasAssertions();
    const found = await matches(await markup(), SPACED, (value) => value !== "0");
    expect(found).toStrictEqual([]);
  });
});

describe("one type scale", () => {
  it("sets text at 12, 14, 16 or 24px only", async () => {
    expect.hasAssertions();
    const found = await matches(await markup(), SIZED, (size) => !TYPE_SCALE.has(size));
    expect(found).toStrictEqual([]);
  });
});

describe("one flat look", () => {
  it("uses no shadows, and rounds corners only with control, surface or full", async () => {
    expect.hasAssertions();
    const quoted = await matches(await sources(), QUOTED, (text) => text.search(FLAT) !== -1);
    expect(quoted).toStrictEqual([]);
  });

  it("weights text only with font-normal, font-semibold or font-bold", async () => {
    expect.hasAssertions();
    const found = await matches(await markup(), WEIGHT, () => true);
    expect(found).toStrictEqual([]);
  });
});

describe("five colours", () => {
  it("the theme holds exactly five colours", async () => {
    expect.hasAssertions();
    const found = await themeColours();
    expect(found).toStrictEqual(COLOURS);
  });

  it("no component uses a brand colour outside the five", async () => {
    expect.hasAssertions();
    const found = await offPaletteUses();
    expect(found).toStrictEqual([]);
  });

  it("every brand variable in use is defined", async () => {
    expect.hasAssertions();
    const core = await read("../../vendor/base/sm-core.css");
    const defined = new Set(
      [...core.matchAll(/(?<name>--sm-[\w-]+):/gu)].map((m) => m.groups?.name),
    );
    const files = [
      ...(await markup()),
      "src/index.css",
      ...["sm-core.css", "sm-tailwind.css", "sm-ui.css"].map((f) => `../../vendor/base/${f}`),
    ];
    const missing = await matches(
      files,
      /var\((?<value>--sm-[\w-]+)/gu,
      (name) => !defined.has(name),
    );
    expect(missing).toStrictEqual([]);
  });

  it("has no raw colours or gradients in the app's code", async () => {
    expect.hasAssertions();
    const found = await colourLiterals();
    expect(found).toStrictEqual([]);
  });
});
