import { expect, test } from "@playwright/test";

import { rollOnce, stored } from "./helpers";
import {
  AT_FIRST,
  COUNT,
  expectWholeLog,
  FEED_AT_FIRST,
  likeSafari,
  openPartLog,
  rows,
  savedInputs,
  savedRolls,
  shownInputs,
  watchRow,
} from "./part-log";
import { openSeeded } from "./seed";
import { openUnloaded } from "./unloaded";

const TALL_ROLLS = 200;

test("a full log opens on its newest rolls, then the older ones join above", async ({ page }) => {
  const addOlder = await openPartLog(page);
  await expect(rows(page)).toHaveCount(AT_FIRST);
  await expect(page.getByRole("button", { name: "New preset" })).toBeVisible();
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await addOlder();
  await expectWholeLog(page);
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
  await expect(page.locator(".roll-arrive")).toHaveCount(0);
  await expect(page.locator(".log-row:not([data-drawn])")).toHaveCount(0);
  await page.getByLabel("Formula").press("Escape");
  await expect(rows(page).last()).toBeFocused();
});

test("a log of big repeats is added in parts, and all of it arrives", async ({ page }) => {
  await openSeeded(page, { rollLog: savedRolls("100x d6", 80) }, "roll 80.");
  await expectWholeLog(page, 80);
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await expect(rows(page).nth(-2).locator(".log-row > :last-child")).toBeInViewport();
});

for (const [layout, viewport] of [
  ["beside the big roll", { width: 1280, height: 720 }],
  ["above the big roll", { width: 390, height: 844 }],
] as const) {
  for (const browser of ["Chromium", "a browser like Safari"]) {
    test.describe(`older rows never move what is being read ${layout}, in ${browser}`, () => {
      test.use({ viewport });

      test.beforeEach(async ({ page }) => {
        if (browser !== "Chromium") await likeSafari(page);
      });

      for (const [place, at] of [
        ["part way up", 300],
        ["at the very top", 0],
        ["one pixel from the top", 1],
      ] as const) {
        test(place, async ({ page }) => {
          await openPartLog(page, "3x 40d6", TALL_ROLLS);
          const input = `roll ${TALL_ROLLS - Math.ceil(FEED_AT_FIRST / 3)}.`;
          await expect(rows(page).first()).toContainText(input);
          expect(await page.evaluate(watchRow, { at, input })).toStrictEqual([0]);
          await expectWholeLog(page, TALL_ROLLS);
          await expect(page.getByRole("button", { name: "Jump to newest" })).toBeVisible();
        });
      }

      test("at the newest roll", async ({ page }) => {
        await openPartLog(page, "3x 40d6", TALL_ROLLS);
        expect(
          await page.evaluate(watchRow, { at: 1e6, input: `roll ${TALL_ROLLS - 1}.` }),
        ).toStrictEqual([0]);
        await expectWholeLog(page, TALL_ROLLS);
        await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
      });
    });
  }
}

test("a roll made while older rows are on their way is shown once and saved after the rest", async ({
  page,
}) => {
  const addOlder = await openPartLog(page);
  await rollOnce(page, "d6");
  await expect(rows(page)).toHaveCount(AT_FIRST + 1);
  await expect(rows(page).last()).toContainText("d6");
  await addOlder();
  await expectWholeLog(page);
  const all = [...savedRolls("d20").map((entry) => entry.input), "d6"].slice(1);
  expect(await shownInputs(page)).toStrictEqual(all);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
  await expect(page.locator(".roll-arrive")).toHaveCount(1);
  await expect(rows(page).last().locator(".roll-arrive")).toBeAttached();
});

test("a page closed before the older rows arrive keeps every roll", async ({ page }) => {
  await openPartLog(page);
  await rollOnce(page, "d6");
  await expect(rows(page).last()).toContainText("d6");
  await page.goto("/blank-page-for-seeding");
  const all = [...savedRolls("d20").map((entry) => entry.input), "d6"].slice(1);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});

test("clearing before the older rows arrive clears them too, and Undo brings all back", async ({
  page,
}) => {
  const addOlder = await openPartLog(page);
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  await expect.poll(async () => stored(page, "rollLog")).toBeUndefined();
  await page.getByRole("button", { name: "Undo" }).click();
  await addOlder();
  await expectWholeLog(page);
  const all = savedRolls("d20").map((entry) => entry.input);
  expect(await shownInputs(page)).toStrictEqual(all);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});

test("undoing a clear shows the newest rolls first, then the rest", async ({ page }) => {
  const addOlder = await openPartLog(page);
  await addOlder();
  await expectWholeLog(page);
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  const atFirst = await page.evaluateHandle(() => {
    const counts: number[] = [];
    new MutationObserver(() => {
      counts.push(document.querySelectorAll('[role="treeitem"]').length);
    }).observe(document.body, { childList: true, subtree: true });
    return counts;
  });
  await page.getByRole("button", { name: "Undo" }).click();
  await expectWholeLog(page);
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  expect(await atFirst.evaluate((counts) => counts.find((count) => count > 0))).toBe(AT_FIRST);
  const all = savedRolls("d20").map((entry) => entry.input);
  expect(await shownInputs(page)).toStrictEqual(all);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});

test("another tab's rolls and clearing reach a log that is still filling", async ({
  context,
  page,
}) => {
  const addOlder = await openPartLog(page);
  const other = await context.newPage();
  await other.goto("/");
  await expect(rows(other)).toHaveCount(COUNT);
  await rollOnce(other, "d8");
  await expect(rows(page).last()).toContainText("d8");
  await expect(rows(page)).toHaveCount(AT_FIRST + 1);
  await other.getByRole("button", { name: "Roll log menu" }).click();
  await other.getByRole("menuitem", { name: "Clear roll log" }).click();
  await other.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  await rollOnce(page, "d6");
  await addOlder();
  await expectWholeLog(page, 1);
});

test("Escape goes to the newest roll without waiting, and Home still finds the oldest", async ({
  page,
}) => {
  await openPartLog(page);
  await page.getByLabel("Formula").press("Escape");
  await expect(rows(page).last()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(rows(page).nth(-2)).toBeFocused();
  await expect(rows(page)).toHaveCount(AT_FIRST);
  await page.keyboard.press("Home");
  await expectWholeLog(page);
  await expect(rows(page).first()).toBeFocused();
  await expect(rows(page).first()).toBeInViewport();
  await page.keyboard.press("ArrowDown");
  await expect(rows(page).nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(rows(page).last()).toBeFocused();
});

test("Up from the oldest row so far reaches the one before it", async ({ page }) => {
  await openPartLog(page);
  await rows(page).first().focus();
  await expect(rows(page)).toHaveCount(AT_FIRST);
  await page.keyboard.press("ArrowUp");
  await expectWholeLog(page);
  await expect(rows(page).nth(COUNT - AT_FIRST - 1)).toBeFocused();
});

test("an earlier roll can be picked and put back while older rows are on their way", async ({
  page,
}) => {
  const addOlder = await openPartLog(page);
  const picked = page.getByRole("region", { name: "Earlier roll" });
  await rows(page).nth(-3).click();
  await expect(picked).toContainText(`roll ${COUNT - 2}.`);
  await expect(rows(page)).toHaveCount(AT_FIRST);
  await addOlder();
  await expectWholeLog(page);
  await expect(picked).toContainText(`roll ${COUNT - 2}.`);
  await expect(rows(page).nth(-3)).toBeFocused();
  await expect(rows(page).nth(-3)).toHaveAttribute("aria-selected", "true");
  await expect(rows(page).nth(-3)).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Back to latest" }).click();
  await expect(picked).toHaveCount(0);
  await expect(rows(page).last()).toBeFocused();
  await expect(rows(page).last()).toContainText(`roll ${COUNT}.`);
});

test("Back to latest works before the older rows arrive", async ({ page }) => {
  const addOlder = await openPartLog(page);
  await rows(page).first().click();
  await page.getByRole("button", { name: "Back to latest" }).click();
  await expect(rows(page).last()).toBeFocused();
  await expect(rows(page)).toHaveCount(AT_FIRST);
  await addOlder();
  await expectWholeLog(page);
  await expect(rows(page).last()).toBeFocused();
  await expect(rows(page).nth(-2)).toBeInViewport({ ratio: 1 });
});

test("nobody is told the log is empty before it has been read", async ({ page }) => {
  const rollLog = savedRolls("d20", 3);
  await openSeeded(page, { rollLog }, "roll 3.");
  const finishLoading = await openUnloaded(page);
  await expect(page.getByLabel("Formula")).toBeVisible();
  await expect(page.getByText("Rolls will appear here.")).toBeHidden();
  await expect(page.getByRole("button", { name: "Roll 1d20+5" })).toHaveCount(0);
  await rollOnce(page, "d6");
  await expect(rows(page)).toHaveCount(1);
  await finishLoading();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator(".roll-arrive")).toHaveCount(0);
  const all = [...rollLog.map((entry) => entry.input), "d6"];
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});
