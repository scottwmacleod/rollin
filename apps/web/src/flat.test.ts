import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vitest";

const BANNED =
  /(?<![\w-])(?:shadow(?:-[\w/[\]]+)?|rounded(?:-(?:t|r|b|l|s|e|x|y|tl|tr|br|bl|ss|se|es|ee))?(?:-(?:none|xs|sm|md|lg|xl|2xl|3xl|4xl|0|1|\[[^\]]*\]))?)(?![\w-])/gu;

test("no component uses shadows, and corners come only from rounded-control, rounded-surface or rounded-full", () => {
  const offenders = readdirSync(__dirname, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/u.test(f) && !/\.test\.tsx?$/u.test(f))
    .flatMap((f) =>
      [...readFileSync(join(__dirname, f), "utf8").matchAll(/"[^"\n]*"|`[^`]*`/g)].flatMap((m) =>
        [...m[0].matchAll(BANNED)].map((b) => `${f}: ${b[0]}`),
      ),
    );
  expect(offenders).toEqual([]);
});
