import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { expectClean } from "./axe";
import {
  dialog,
  earlierRow,
  expectCovered,
  expectUncovered,
  logArea,
  openWithLog,
  pointsThatReachLog,
  pressEveryKey,
  pressKeys,
  ROLLS,
  rowsReadAloud,
  scrolledTo,
  selectedText,
  watchFocusInLog,
} from "./covered-log";
import { rollOnce } from "./helpers";
import { log } from "./layout";

const press = (name: RegExp | string) => async (page: Page) => {
  await page.getByRole("button", { name }).first().click();
};
const pressIn = (name: RegExp | string) => async (page: Page) => {
  await dialog(page).getByRole("button", { name, exact: true }).click();
};
const key = (name: string) => async (page: Page) => {
  await page.keyboard.press(name);
};
const command = (search: string) => async (page: Page) => {
  await page.keyboard.press("Control+k");
  await dialog(page).getByRole("combobox").fill(search);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
};
const fromPanel = (name: string) => async (page: Page) => {
  await press(/^Character:/u)(page);
  await pressIn(name)(page);
};
const outside = async (page: Page) => {
  const width = page.viewportSize()?.width ?? 0;
  await page.mouse.click(width - 4, 300);
};
const nameIt = async (page: Page) => {
  await dialog(page).getByLabel("Name").fill("dex");
};

const WAYS: [
  name: string,
  open: (page: Page) => Promise<void>,
  close: (page: Page) => Promise<void>,
][] = [
  ["the palette, closed with Escape", key("Control+k"), key("Escape")],
  ["the palette, closed by a press outside", press(/^Commands/u), outside],
  ["Settings, closed with Escape", key("Control+,"), key("Escape")],
  ["Settings, closed with Done", press(/^Settings/u), pressIn("Done")],
  ["Settings, opened from the palette", command("settings"), key("Escape")],
  ["Help, closed by using an example", key("Control+/"), pressIn("Use 3d6")],
  ["the side panel, closed with Close", press(/^Character:/u), pressIn("Close")],
  ["the side panel, closed by a press outside", press(/^Character:/u), outside],
  ["the side panel, closed by rolling a preset", press(/^Character:/u), pressIn(/^stab/u)],
  ["a new variable from the side panel, cancelled", fromPanel("New variable"), pressIn("Cancel")],
  [
    "a new character from the palette, saved",
    command("new character"),
    async (page) => {
      await nameIt(page);
      await pressIn("Create")(page);
    },
  ],
  [
    "a variable, removed",
    press("Edit @str 3"),
    async (page) => {
      await pressIn("Remove")(page);
      await pressIn("Yes, remove")(page);
    },
  ],
];

for (const [layout, viewport] of [
  ["computer", { width: 1280, height: 720 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test.describe(`on a ${layout}`, () => {
    test.use({ viewport });

    for (const [name, open, close] of WAYS) {
      test(`${name}: the log is out of reach while it's open and back after`, async ({ page }) => {
        const complaints = await openWithLog(page);
        await earlierRow(page).focus();
        await open(page);
        await expectCovered(page);
        await expect(logArea(page).locator("[inert]")).toHaveCount(0);
        expect(await pointsThatReachLog(page)).toBe(0);
        await close(page);
        await expectUncovered(page);
        await expect(log(page).getByRole("treeitem").first()).toBeVisible();
        expect(complaints).toStrictEqual([]);
      });
    }
  });
}

test("selecting everything behind a dialog leaves the log out", async ({ page }) => {
  await openWithLog(page);
  await page.keyboard.press("Control+/");
  await expectCovered(page);
  await page.keyboard.press("Control+a");
  await expect(logArea(page)).toHaveAttribute("inert", "");
  const selected = await selectedText(page);
  expect(selected).toContain("Roll the same thing six times");
  expect(selected).not.toContain("roll 1");
  expect(await rowsReadAloud(page)).toBe(0);
  await page.keyboard.press("Escape");
  await expectUncovered(page);
});

test("log text selected before a dialog opens is left out too", async ({ page }) => {
  await openWithLog(page);
  await logArea(page).evaluate((area) => {
    document.getSelection()?.selectAllChildren(area);
  });
  await page.getByRole("button", { name: /^Settings/u }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toHaveCount(1);
  await expect.poll(async () => selectedText(page)).not.toContain("roll 1");
  await expect.poll(async () => rowsReadAloud(page)).toBe(0);
  await page.keyboard.press("Escape");
  await expectUncovered(page);
});

test("leaving the page with a dialog open keeps the browser's find and Tab out of the log", async ({
  page,
}) => {
  await openWithLog(page);
  await page.keyboard.press("Control+,");
  await expectCovered(page);
  await page.evaluate(() => dispatchEvent(new Event("blur")));
  await expect(logArea(page)).toHaveAttribute("inert", "");
  expect(await rowsReadAloud(page)).toBe(0);
  await page.keyboard.press("Escape");
  await expectUncovered(page);
});

test("focus put on a covered roll doesn't stay there", async ({ page }) => {
  const complaints = await openWithLog(page);
  await page.keyboard.press("Control+,");
  await expectCovered(page);
  await page
    .locator('[data-roll-scroll] [role="treeitem"]')
    .last()
    .evaluate((row: HTMLElement) => {
      row.focus();
    });
  await expect.poll(async () => rowsReadAloud(page)).toBe(0);
  await expect(page.locator("[data-roll-area] :focus")).toHaveCount(0);
  await pressKeys(page, ["Tab", "Tab", "Tab"]);
  await expect(dialog(page).locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expectUncovered(page);
  await page.keyboard.press("Control+,");
  await expectCovered(page);
  expect(complaints).toStrictEqual([]);
});

test("the wheel, a drag and a press outside a form can't touch the log", async ({ page }) => {
  await openWithLog(page);
  await page.getByRole("button", { name: "New preset" }).click();
  await expectCovered(page);
  const scrolled = await scrolledTo(page);
  expect(scrolled).toBeGreaterThan(0);
  await page.mouse.move(1100, 200);
  await page.mouse.wheel(0, -400);
  await page.mouse.down();
  await page.mouse.move(1150, 400, { steps: 5 });
  await page.mouse.up();
  await page.mouse.dblclick(1100, 200);
  const selected = await selectedText(page);
  expect(selected.trim()).toBe("");
  expect(await scrolledTo(page)).toBe(scrolled);
  await expect(page.getByRole("region", { name: "Earlier roll" })).toHaveCount(0);
  await expectCovered(page);
});

test("another tab can roll and clear behind a dialog, and turning the screen keeps it covered", async ({
  context,
  page,
}) => {
  await openWithLog(page);
  const other = await context.newPage();
  await other.goto("/");
  await expect(log(other).getByRole("treeitem")).toHaveCount(ROLLS);
  await page.bringToFront();
  await page.getByRole("button", { name: /^Character:/u }).click();
  await expectCovered(page);
  await rollOnce(other, "d8");
  await expect(page.locator('[data-roll-area] [role="treeitem"]')).toHaveCount(ROLLS + 1);
  expect(await rowsReadAloud(page)).toBe(0);
  await page.setViewportSize({ width: 844, height: 390 });
  expect(await pointsThatReachLog(page)).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await pointsThatReachLog(page)).toBe(0);
  await expectCovered(page);
  await other.getByRole("button", { name: "Roll log menu" }).click();
  await other.getByRole("menuitem", { name: "Clear roll log" }).click();
  await other.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.locator("[data-roll-area]")).toContainText("Rolls will appear here.");
  const reached = await watchFocusInLog(page);
  await pressEveryKey(page, { unfocused: true });
  expect(await reached()).toBeNull();
  await rollOnce(other, "d6");
  await expect(page.locator('[data-roll-area] [role="treeitem"]')).toHaveCount(1);
  expect(await rowsReadAloud(page)).toBe(0);
  await pressIn("Close")(page);
  await expectUncovered(page);
  await expect(log(page).getByRole("treeitem")).toHaveCount(1);
});

test("asking to clear the log doesn't cover it", async ({ page }) => {
  await openWithLog(page);
  await command("clear roll")(page);
  await expect(page.getByRole("button", { name: "Yes, clear" })).toBeFocused();
  await expectUncovered(page);
  expect(await rowsReadAloud(page)).toBe(ROLLS);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.keyboard.press("Control+k");
  await expectCovered(page);
  await expectClean(page, "palette over a log");
});
