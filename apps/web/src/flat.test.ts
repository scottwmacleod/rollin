import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vitest";

const BANNED =
  /(?<![\w-])(shadow(-[\w/[\]]+)?|rounded(-(none|xs|sm|md|lg|xl|2xl|3xl|4xl|0|1|\[[^\]]*\]))?)(?![\w-])/g;

test("no component uses shadows, and corners come only from rounded-control, rounded-surface or rounded-full", () => {
  const offenders = readdirSync(__dirname)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".test.ts"))
    .flatMap((f) =>
      [...readFileSync(join(__dirname, f), "utf8").matchAll(/"[^"\n]*"|`[^`]*`/g)].flatMap((m) =>
        [...m[0].matchAll(BANNED)].map((b) => `${f}: ${b[0]}`),
      ),
    );
  expect(offenders).toEqual([]);
});
