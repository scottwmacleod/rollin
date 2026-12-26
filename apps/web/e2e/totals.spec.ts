import { expect, test } from "@playwright/test";

import { rollOnce, script } from "./helpers";
import { leftEdge, log, rightEdge } from "./layout";
import { openSeeded } from "./seed";

async function clashes(area: Element): Promise<string[]> {
  await Promise.all(area.getAnimations({ subtree: true }).map(async (a) => a.finished));
  const all = [...area.querySelectorAll(".big-roll-result, .die, .big-roll-sign")];
  const parts = all.map((el) => ({ text: el.textContent, box: el.getBoundingClientRect() }));
  const edge = area.getBoundingClientRect();
  const outside = parts.filter(({ box }) => box.left < edge.left || box.right > edge.right);
  const covered = parts.filter(({ box: a }, i) =>
    parts
      .slice(i + 1)
      .some(
        ({ box: b }) =>
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1,
      ),
  );
  return [...outside, ...covered].map(({ text }) => text);
}

function totalsShowWhole(where: string, [width, height]: [number, number], formula: string): void {
  test(`every total shows whole ${where}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const val = { name: "val", title: "Val", system: "pf2e", vars: {}, presets: { stab: "d20" } };
    await script(page, [20, 9], [10, 8], [10, 8], [10, 8], [10, 8]);
    await openSeeded(page, { characters: { active: "val", characters: [val] } }, "stab");
    await rollOnce(page, formula);
    await expect(page.locator("[data-rolls] [data-total]").nth(1)).toBeVisible();
    expect(await page.locator("[data-rolls] .scroll-fade").evaluate(clashes)).toStrictEqual([]);
  });
}

test.describe("long totals", () => {
  const sums = "d20+9, 2d10*100, 2d10*100";
  totalsShowWhole("on an upright tablet", [768, 1024], sums);
  totalsShowWhole("in a narrow window", [900, 700], sums);
  totalsShowWhole("on a sideways phone", [734, 343], "d20+9, d10*1000000");
});

test("a total of many digits shows whole beside another roll", async ({ page }) => {
  await script(page, [10, 9], [20, 8]);
  await page.goto("/");
  await rollOnce(page, "d10*10000000, d20");
  const totals = log(page).locator("[data-total]");
  await expect(totals).toHaveCount(2);
  const area = page.locator("[data-rolls] .scroll-fade");
  expect(await leftEdge(totals.first())).toBeGreaterThanOrEqual(await leftEdge(area));
  expect(await rightEdge(totals.first())).toBeLessThan(await leftEdge(totals.last()));
  expect(await rightEdge(totals.last())).toBeLessThanOrEqual(await rightEdge(area));
});
