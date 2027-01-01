import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { presetRow } from "./helpers";
import { numberedPresets, openSeeded } from "./seed";

export const log = (page: Page) => page.getByRole("tree", { name: "Roll log" });

export const said = (page: Page, words: RegExp | string): Locator =>
  log(page).getByRole("treeitem", { name: words });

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
  expect(box).not.toBeNull();
  expect(bar).not.toBeNull();
  if (!box || !bar) return;
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1);
  expect(box.y).toBeGreaterThanOrEqual(0);
}

export const leftEdge = async (item: Locator): Promise<number> =>
  item.evaluate((el) => el.getBoundingClientRect().left);

export const rightEdge = async (item: Locator): Promise<number> =>
  item.evaluate((el) => el.getBoundingClientRect().right);

export async function expectDialogFits(page: Page, lastButton: string): Promise<void> {
  const dialog = page
    .getByRole("dialog")
    .filter({ has: page.getByRole("button", { name: lastButton, exact: true }) });
  const last = dialog.getByRole("button", { name: lastButton, exact: true });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  const outside = await dialog.evaluate((el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return {
      above: Math.max(0, -top),
      below: Math.max(0, bottom - window.innerHeight),
      sideways: el.scrollWidth - el.clientWidth,
    };
  });
  expect(outside).toStrictEqual({ above: 0, below: 0, sideways: 0 });
}

export async function overlappingButtons(group: Locator): Promise<number> {
  return group.getByRole("button").evaluateAll((all) => {
    const boxes = all.map((el) => el.getBoundingClientRect());
    return boxes.filter((a, i) =>
      boxes
        .slice(i + 1)
        .some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
    ).length;
  });
}

export async function gapUnderLog(page: Page): Promise<number> {
  const entry = await log(page).getByRole("treeitem").last().boundingBox();
  const chips = await presetRow(page).getByRole("button").first().boundingBox();
  if (!entry || !chips) return Number.POSITIVE_INFINITY;
  return Math.abs(chips.y - (entry.y + entry.height));
}
