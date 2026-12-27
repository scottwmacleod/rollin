import { expect, test } from "@playwright/test";

import {
  dialog,
  earlierRow,
  expectCovered,
  expectUncovered,
  fromNewest,
  logArea,
  openWithLog,
  pointsThatReachLog,
  pressEveryKey,
  pressKeys,
  ROLLS,
  rowsReadAloud,
  selectedText,
  tabPastButtons,
  watchFocusInLog,
} from "./covered-log";
import { rollOnce } from "./helpers";
import { log } from "./layout";
import { likeSafari } from "./part-log";

for (const browser of ["Chromium", "a browser like Safari"]) {
  test.describe(`opened with a shortcut in ${browser}`, () => {
    test.beforeEach(async ({ page }) => {
      if (browser !== "Chromium") await likeSafari(page);
    });

    for (const [name, shortcut] of [
      ["the palette", "Control+k"],
      ["Settings", "Control+,"],
      ["Help", "Control+/"],
    ] as const) {
      test(`${name} gives focus back to the roll it was opened from`, async ({ page }) => {
        await openWithLog(page);
        await earlierRow(page).focus();
        await page.keyboard.press(shortcut);
        await expectCovered(page);
        await page.keyboard.press("Escape");
        await expectUncovered(page);
        await expect(earlierRow(page)).toBeFocused();
        await page.keyboard.press("ArrowUp");
        await expect(log(page).getByRole("treeitem").nth(-4)).toBeFocused();
      });

      test(`no key reaches the log behind ${name}, even when nothing has focus`, async ({
        page,
      }) => {
        await openWithLog(page);
        await page.keyboard.press(shortcut);
        await expectCovered(page);
        const reached = await watchFocusInLog(page);
        const away = await fromNewest(page);
        await pressEveryKey(page, { unfocused: false });
        await pressEveryKey(page, { unfocused: true });
        expect(await reached()).toBeNull();
        expect(await fromNewest(page)).toBe(away);
        await expect(dialog(page)).toHaveCount(1);
        expect(await rowsReadAloud(page)).toBe(0);
        await page.keyboard.press("Escape");
        await expectUncovered(page);
      });
    }
  });
}

test("a short log is blocked the library's way", async ({ page }) => {
  await openWithLog(page, 20);
  await page.keyboard.press("Control+,");
  await expect(dialog(page)).toHaveCount(1);
  await expect(page.locator("[data-roll-area][aria-hidden]")).toHaveCount(0);
  await expect.poll(async () => rowsReadAloud(page)).toBe(0);
  const reached = await watchFocusInLog(page);
  await pressEveryKey(page, { unfocused: true });
  expect(await reached()).toBeNull();
  await page.keyboard.press("Escape");
  await expectUncovered(page);
});

test("a long log in a browser like Safari is covered, with the same guarantees", async ({
  page,
}) => {
  await likeSafari(page);
  const complaints = await openWithLog(page);
  await earlierRow(page).focus();
  await page.getByRole("button", { name: /^Help/u }).click();
  await expectCovered(page);
  await expect(logArea(page).locator("[inert]")).toHaveCount(0);
  expect(await pointsThatReachLog(page)).toBe(0);
  await page.evaluate(() => dispatchEvent(new Event("blur")));
  await expect(logArea(page)).toHaveAttribute("inert", "");
  expect(await rowsReadAloud(page)).toBe(0);
  await page.keyboard.press("Escape");
  await expectUncovered(page);
  await page.keyboard.press("Control+,");
  await expectCovered(page);
  await page.keyboard.press("Control+a");
  await expect(logArea(page)).toHaveAttribute("inert", "");
  expect(await selectedText(page)).not.toContain("roll 1");
  await page.keyboard.press("Escape");
  await expectUncovered(page);
  expect(complaints).toStrictEqual([]);
});

test("Tab that skips buttons, as Safari's does unless asked, never lands on a roll", async ({
  page,
}) => {
  await likeSafari(page);
  await openWithLog(page);
  await page.evaluate(tabPastButtons);
  await page.keyboard.press("Control+,");
  await expectCovered(page);
  const reached = await watchFocusInLog(page);
  await pressKeys(page, ["Tab", "Tab", "Shift+Tab", "Tab"]);
  expect(await reached()).toBeNull();
  await expect(dialog(page).locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expectUncovered(page);
});

test("Tab in a browser like Safari blocks only what Tab can reach, not every row", async ({
  context,
  page,
}) => {
  await likeSafari(page);
  await openWithLog(page);
  const other = await context.newPage();
  await other.goto("/");
  await expect(log(other).getByRole("treeitem")).toHaveCount(ROLLS);
  await page.bringToFront();
  const blocked = logArea(page).locator("[inert]");
  await page.evaluate(tabPastButtons);
  await page.keyboard.press("Control+,");
  await expectCovered(page);
  await expect(blocked).toHaveCount(0);
  const reached = await watchFocusInLog(page);
  await pressKeys(page, ["Tab", "Shift+Tab"]);
  await expect(logArea(page)).not.toHaveAttribute("inert");
  await expect(blocked.first()).toBeAttached();
  expect(await blocked.count()).toBeLessThan(5);
  await expectCovered(page);
  await rollOnce(other, "d8");
  await expect(logArea(page).getByRole("treeitem", { includeHidden: true })).toHaveCount(ROLLS + 1);
  await pressKeys(page, ["Tab", "Tab", "Shift+Tab"]);
  expect(await reached()).toBeNull();
  await page.keyboard.press("Escape");
  await expectUncovered(page);
  await expect(blocked).toHaveCount(0);
  await earlierRow(page).focus();
  await expect(earlierRow(page)).toBeFocused();
});
