import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { AT_FIRST, expectWholeLog, likeSafari, openPartLog, rows } from "./part-log";

function watchRowsArrive() {
  const feed = document.querySelector("[data-roll-scroll] > *");
  if (!feed) return;
  const arrived: number[] = [];
  const watch = new MutationObserver((changes) => {
    arrived.push(changes.reduce((sum, change) => sum + change.addedNodes.length, 0));
    document.documentElement.dataset.arrived = arrived.join(" ");
  });
  watch.observe(feed, { childList: true });
}

const rowsArrived = async (page: Page) =>
  page.evaluate(() =>
    (document.documentElement.dataset.arrived ?? "").split(" ").filter(Boolean).map(Number),
  );

function keepScrolling(el: Element) {
  el.scrollTop = 100;
  const timer = setInterval(() => {
    el.scrollTop += 1;
  }, 4);
  return () => {
    clearInterval(timer);
  };
}

test("a browser like Safari adds the older rows a few at a time, so a tap can go between", async ({
  page,
}) => {
  await likeSafari(page);
  const addOlder = await openPartLog(page);
  await page.evaluate(watchRowsArrive);
  await addOlder();
  await expectWholeLog(page);
  expect(await rowsArrived(page)).toStrictEqual([150, 150, 150, 9]);
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
});

test("a browser like Safari adds a log of big repeats in 12 parts at most", async ({ page }) => {
  await likeSafari(page);
  const addOlder = await openPartLog(page, "6x d6");
  await page.evaluate(watchRowsArrive);
  await addOlder();
  await expectWholeLog(page);
  const parts = await rowsArrived(page);
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.length).toBeLessThanOrEqual(12);
});

test("a browser like Safari waits for a scroll to stop before adding older rows", async ({
  page,
}) => {
  await likeSafari(page);
  const addOlder = await openPartLog(page);
  const feed = page.locator("[data-roll-scroll]");
  const stop = await feed.evaluateHandle(keepScrolling);
  const before = await rows(page).count();
  await addOlder();
  await page.waitForTimeout(400);
  await expect(rows(page)).toHaveCount(before);
  await stop.evaluate((stopScrolling) => {
    stopScrolling();
  });
  await expectWholeLog(page);
});

function watchRoot() {
  const root = document.documentElement;
  new MutationObserver((changes) => {
    const touched = changes.some((change) => change.target === root);
    const rowsNow = document.querySelectorAll('[role="treeitem"]').length;
    if (touched) root.dataset.rowsWhenTouched ??= String(rowsNow);
  }).observe(root, { attributeFilter: ["style"], childList: true, subtree: true });
}

test("a browser like Safari restyles the page while the log is short, so the first dialog doesn't have to", async ({
  page,
}) => {
  await likeSafari(page);
  const addOlder = await openPartLog(page);
  const root = page.locator("html");
  await page.evaluate(watchRoot);
  await expect(root).not.toHaveAttribute("data-rows-when-touched");
  await addOlder();
  await expectWholeLog(page);
  await expect(root).toHaveAttribute("data-rows-when-touched", String(AT_FIRST));
  await expect(root).toHaveAttribute("style", "");
});

const styleSheets = async (page: Page) =>
  page
    .locator('style, link[rel="stylesheet"]')
    .evaluateAll((sheets) => sheets.map((sheet) => sheet.outerHTML));

test("on an iPhone, no dialog adds a style sheet, which would make Safari restyle the whole log", async ({
  page,
}) => {
  await likeSafari(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "platform", { get: () => "iPhone" });
  });
  const addOlder = await openPartLog(page);
  await addOlder();
  await expectWholeLog(page);
  const before = await styleSheets(page);
  await page.getByRole("button", { name: /^Help/u }).click();
  await expect(page.locator("[data-scroll-guard]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: /^Settings/u }).click();
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  expect(await styleSheets(page)).toStrictEqual(before);
});
