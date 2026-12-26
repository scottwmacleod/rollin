import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectWholeLog, likeSafari, openPartLog, rows } from "./part-log";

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
