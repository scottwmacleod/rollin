import { expect, type Page } from "@playwright/test";

import { numberedPresets, openSeeded } from "./seed";

export const log = (page: Page) => page.getByRole("tree", { name: "Roll log" });

export async function rollMany(page: Page, count: number) {
  const field = page.getByLabel("Formula");
  for (let n = 1; n <= count; n++) {
    await field.fill(`d20+${n}`);
    await field.press("Enter");
  }
}

export async function openWithPresets(page: Page, count: number) {
  await openSeeded(page, { globalPresets: numberedPresets(count) }, "preset01");
}

export async function expectNoPageScroll(page: Page) {
  const overflow = await page.evaluate(() => ({
    x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    y: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    top: window.scrollY,
  }));
  expect(overflow.x).toBeLessThanOrEqual(0);
  expect(overflow.y).toBeLessThanOrEqual(0);
  expect(overflow.top).toBe(0);
}

export async function expectNewestAboveFormulaBar(page: Page, formula: string) {
  const entry = log(page).getByText(formula, { exact: true }).last();
  await expect(entry).toBeVisible();
  const box = await entry.boundingBox();
  const bar = await page.locator("form").boundingBox();
  const frame = await log(page).boundingBox();
  expect(box).not.toBeNull();
  expect(bar).not.toBeNull();
  if (!box || !bar || !frame) return;
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  expect(box.y).toBeGreaterThanOrEqual(0);
}
