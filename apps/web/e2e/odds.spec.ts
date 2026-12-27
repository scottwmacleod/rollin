import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { expectClean } from "./axe";
import { rollOnce, script } from "./helpers";
import { expectNoPageScroll, log, said } from "./layout";
import { openSeeded } from "./seed";

const charts = (page: Page) => page.locator("[data-odds]");
const oddsButton = (page: Page) => page.getByRole("button", { name: "Odds" });

async function openWithOdds(page: Page): Promise<void> {
  await openSeeded(page, { settings: { keypad: "auto", odds: true } }, "Formula");
}

async function hiddenBelow(page: Page): Promise<number> {
  return page
    .locator("[data-rolls] .scroll-fade")
    .evaluate((el) => el.scrollHeight - el.clientHeight);
}

test("odds start off, and stay on after a reload once switched on", async ({ page }) => {
  await script(page, [20, 9]);
  await page.goto("/");
  await expect(oddsButton(page)).toHaveCount(0);
  await rollOnce(page, "d20+5");
  await expect(oddsButton(page)).toHaveAttribute("aria-pressed", "false");
  await expect(charts(page)).toHaveCount(0);

  await oddsButton(page).click();
  await expect(oddsButton(page)).toHaveAttribute("aria-pressed", "true");
  await expect(charts(page)).toContainText("Average 15.5 · beats 40% of rolls");
  await expect(said(page, "beats 40% of rolls")).toHaveCount(1);

  await page.reload();
  await expect(charts(page)).toHaveCount(1);
  await oddsButton(page).click();
  await expect(charts(page)).toHaveCount(0);
});

test("pointing at a bar gives the chance of that total or more", async ({ page }) => {
  await script(page, [20, 9]);
  await openWithOdds(page);
  await rollOnce(page, "d20+5");
  const bars = charts(page).locator("svg");
  const width = await bars.evaluate((el) => el.getBoundingClientRect().width);
  await bars.hover({ position: { x: width * 0.99, y: 10 } });
  await expect(charts(page)).toContainText("25 or more: 5%");
  await page.getByLabel("Formula").hover();
  await expect(charts(page)).toContainText("beats 40% of rolls");
});

test("a variable inside the dice has odds, and keeps them after a reload", async ({ page }) => {
  const characters = [{ name: "mira", vars: { size: 8 }, presets: {} }];
  await openSeeded(
    page,
    { characters: { active: "mira", characters }, settings: { keypad: "auto", odds: true } },
    "Formula",
  );
  await rollOnce(page, "2d@size");
  await expect(charts(page)).toContainText("Average 9 ·");
  await page.reload();
  await expect(charts(page)).toContainText("Average 9 ·");
});

test("each part of an attack gets a chart, repeats share one, and an earlier roll keeps its own", async ({
  page,
}) => {
  await openWithOdds(page);
  await rollOnce(page, "d20+5, d8+3");
  await expect(charts(page)).toHaveCount(2);
  await rollOnce(page, "6x 4d6dl1");
  await expect(charts(page)).toHaveCount(1);
  await expect(charts(page)).toContainText("Average 12.2 · yours averaged");
  await log(page).getByRole("treeitem").first().click();
  await expect(page.locator("[data-earlier-roll] [data-odds]")).toHaveCount(2);
  await expect(oddsButton(page)).toHaveCount(1);
  await rollOnce(page, "3d6!kh2");
  await expect(charts(page)).toContainText("No odds for this kind of roll");
  await rollOnce(page, "d4, d6, d8, d10");
  await expect(charts(page)).toContainText("Too many different rolls to show odds");
});

function passesAxe(colorScheme: "light" | "dark"): void {
  test(`odds pass axe in ${colorScheme}, natural 20 included`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await script(page, [20, 9], [20, 20]);
    await openWithOdds(page);
    await rollOnce(page, "d20+5");
    await expect(charts(page)).toHaveCount(1);
    await expectClean(page, "a plain roll");
    await rollOnce(page, "d20+5");
    await expect(page.locator('.big-roll[data-mood="hit"]')).toBeVisible();
    await expectClean(page, "a natural 20");
  });
}

function fitsOn(where: string, width: number, height: number): void {
  test(`an attack and its odds fit without scrolling on ${where}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openWithOdds(page);
    await rollOnce(page, "d20+7, d8+4");
    await expect(charts(page)).toHaveCount(2);
    await expect.poll(async () => hiddenBelow(page)).toBeLessThanOrEqual(1);
    await expectNoPageScroll(page);
  });
}

test.describe("odds on every screen", () => {
  passesAxe("light");
  passesAxe("dark");
  fitsOn("a computer", 1280, 800);
  fitsOn("an upright phone", 390, 844);
  fitsOn("a sideways phone", 844, 390);
});
