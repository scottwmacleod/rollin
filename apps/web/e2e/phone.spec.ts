import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { expectClean } from "./axe";
import { rollOnce, script } from "./helpers";
import {
  expectDialogFits,
  expectNewestAboveFormulaBar,
  expectNoPageScroll,
  leftEdge,
  log,
  openWithPresets,
  overlappingButtons,
  rightEdge,
  rollMany,
} from "./layout";
import { openSeeded } from "./seed";

async function expectEveryDialogFits(page: Page): Promise<void> {
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Help" }).tap();
  await expectDialogFits(page, "Done");
  await dialog.getByRole("button", { name: "Done" }).tap();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Settings" }).tap();
  await expectDialogFits(page, "Done");
  await dialog.getByRole("button", { name: "Done" }).tap();
  await expect(dialog).toHaveCount(0);

  await openSeeded(
    page,
    {
      characters: {
        active: "aria",
        characters: [
          {
            name: "aria",
            title: "Aria",
            system: "dnd5e",
            vars: { dex: 2, str: 3 },
            presets: { attack: "d20+@str", stealth: "d20+@dex", investigation: "d20" },
          },
        ],
      },
    },
    "Aria",
  );
  await page.getByRole("button", { name: "Character: Aria" }).tap();
  await dialog.getByRole("button", { name: "Edit Aria" }).tap();
  await expect(dialog.getByLabel("Crit range")).toBeAttached();
  await expectDialogFits(page, "Save");
  await dialog.getByRole("button", { name: "Cancel" }).tap();

  await page.getByRole("button", { name: "Character: Aria" }).tap();
  await dialog.getByRole("button", { name: "Edit @str" }).tap();
  await dialog.getByLabel("Name").fill("dex");
  await expectDialogFits(page, "Replace");
  await dialog.getByRole("button", { name: "Cancel" }).tap();

  await page.getByRole("button", { name: "Character: Aria" }).tap();
  await dialog.getByRole("button", { name: "Edit attack" }).tap();
  await dialog.getByLabel("Name").fill("stealth");
  await expectDialogFits(page, "Replace");
  await dialog.getByRole("button", { name: "Cancel" }).tap();

  await page.getByRole("button", { name: "Character: Aria" }).tap();
  await dialog.getByRole("button", { name: "Edit investigation" }).tap();
  await dialog.getByRole("button", { name: "Delete" }).tap();
  await expectDialogFits(page, "Keep it");
}

test("the keypad builds a formula by tapping and rolls it", async ({ page }) => {
  await script(page, [6, 4], [6, 5]);
  await page.goto("/");
  const pad = page.getByRole("group", { name: "Dice keypad" });
  await pad.getByRole("button", { name: "2", exact: true }).tap();
  await pad.getByRole("button", { name: "d6", exact: true }).tap();
  await pad.getByRole("button", { name: "plus" }).tap();
  await pad.getByRole("button", { name: "3", exact: true }).tap();
  await expect(page.getByLabel("Formula")).toHaveValue("2d6+3");

  await pad.getByRole("button", { name: "Roll", exact: true }).tap();
  await expect(log(page)).toContainText("total 12");
  await expectNewestAboveFormulaBar(page, "2d6+3");

  await expectClean(page);
});

test("the keypad writes keep-highest and a second roll, and mixes with free typing", async ({
  page,
}) => {
  await page.goto("/");
  const pad = page.getByRole("group", { name: "Dice keypad" });
  await pad.getByRole("button", { name: "2", exact: true }).tap();
  await pad.getByRole("button", { name: "d20", exact: true }).tap();
  await pad.getByRole("button", { name: "kh, keep highest" }).tap();
  await pad.getByRole("button", { name: "1", exact: true }).tap();
  await pad.getByRole("button", { name: "comma, another roll" }).tap();
  await pad.getByRole("button", { name: "d6", exact: true }).tap();
  await expect(page.getByLabel("Formula")).toHaveValue("2d20kh1,d6");
  await expectNoPageScroll(page);

  await page.getByLabel("Formula").fill("d20");
  await pad.getByRole("button", { name: "plus" }).tap();
  await pad.getByRole("button", { name: "5" }).tap();
  await expect(page.getByLabel("Formula")).toHaveValue("d20+5");
  await page.getByLabel("Formula").press("Enter");
  await expect(log(page)).toContainText("d20+5");
});

test("the keypad shows under Auto, and its button hides and restores it", async ({ page }) => {
  await page.goto("/");
  const pad = page.getByRole("group", { name: "Dice keypad" });
  const toggle = page.getByRole("button", { name: "Keypad" });
  await expect(pad).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.tap();
  await expect(pad).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Roll", exact: true })).toBeVisible();
  await toggle.tap();
  await expect(pad).toBeVisible();
});

function keepsHalfTheScreen(phone: string, height: number): void {
  test(`with the keypad on, the roll log keeps about half the screen of ${phone}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height });
    await openWithPresets(page, 5);
    await rollMany(page, 3);
    const viewport = page.viewportSize();
    const scroller = await page.locator("[data-roll-scroll]").boundingBox();
    expect(scroller && viewport && scroller.height / viewport.height).toBeGreaterThanOrEqual(0.45);
  });
}

test.describe("half the screen", () => {
  keepsHalfTheScreen("a short phone", 664);
  keepsHalfTheScreen("a tall phone", 915);
});

test("no shortcut hints show on a touch screen, however wide", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Commands" })).not.toContainText(/⌘|Ctrl/);
  await expect(page.getByRole("button", { name: "Settings" })).not.toContainText(/⌘|Ctrl/);
});

test("a preset chip rolls in one tap, with no sideways scrolling, double-tap zoom or small targets", async ({
  page,
}) => {
  await script(page, [20, 7]);
  await page.goto("/");
  await page.getByLabel("Formula").fill("d20+5");
  await expect(page.getByRole("button", { name: "Save as preset" })).toHaveCount(0);
  await page.getByRole("button", { name: "More" }).tap();
  const item = page.getByRole("menuitem", { name: "Save as preset" });
  await expect.poll(async () => (await item.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await item.tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Formula")).toHaveValue("d20+5");
  await dialog.getByLabel("Name").fill("Attack");
  await dialog.getByRole("button", { name: "Save", exact: true }).tap();
  await expect(dialog).toBeHidden();

  await page
    .getByRole("list", { name: "Preset shortcuts" })
    .getByRole("button", { name: "attack" })
    .tap();
  await expect(log(page)).toContainText("attack · d20+5");
  await expect(log(page)).toContainText("total 12");
  await expectNewestAboveFormulaBar(page, "attack · d20+5");
  await expectNoPageScroll(page);

  await Promise.all(
    [
      page.getByRole("list", { name: "Preset shortcuts" }).getByRole("button").first(),
      page
        .getByRole("group", { name: "Dice keypad" })
        .getByRole("button", { name: "2", exact: true }),
    ].map(async (control) => {
      await expect(control).toHaveCSS("touch-action", "manipulation");
    }),
  );

  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("button, [role=menuitem]")]
      .filter((b) => b.offsetParent !== null)
      .map((b) => ({
        label: b.textContent || b.getAttribute("aria-label"),
        box: { width: b.offsetWidth, height: b.offsetHeight },
      }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ label }) => label),
  );
  expect(small).toEqual([]);

  await expectClean(page);
});

test("Clear is in the More menu on a phone, and asks first", async ({ page }) => {
  await page.goto("/");
  await rollOnce(page, "d6");
  await page.getByRole("button", { name: "More" }).tap();
  const item = page.getByRole("menuitem", { name: "Clear roll log" });
  await expect.poll(async () => (await item.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await item.tap();
  await expect(page.getByRole("button", { name: "Yes, clear" })).toBeVisible();
  await page.getByRole("button", { name: "Yes, clear" }).tap();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
});

test("after a roll the keypad starts a new formula, but a failed roll stays open to fix", async ({
  page,
}) => {
  await script(page, [6, 4], [6, 2], [6, 5], [6, 3], [6, 1], [6, 2]);
  await page.goto("/");
  const pad = page.getByRole("group", { name: "Dice keypad" });
  const formula = page.getByLabel("Formula");
  await pad.getByRole("button", { name: "2", exact: true }).tap();
  await pad.getByRole("button", { name: "d6", exact: true }).tap();
  await pad.getByRole("button", { name: "Roll", exact: true }).tap();
  await expect(log(page)).toContainText("total 6");

  await expect(formula).toHaveValue("2d6");
  await pad.getByRole("button", { name: "Roll", exact: true }).tap();
  await expect(log(page)).toContainText("total 8");

  await pad.getByRole("button", { name: "plus" }).tap();
  await expect(formula).toHaveValue("2d6+");
  const toggle = page.getByRole("button", { name: "Keypad" });
  const before = await Promise.all([
    pad.boundingBox(),
    toggle.boundingBox(),
    formula.boundingBox(),
  ]);
  await pad.getByRole("button", { name: "Roll", exact: true }).tap();
  await expect(page.locator("#formula-error")).toContainText("stops too soon");
  const after = await Promise.all([pad.boundingBox(), toggle.boundingBox(), formula.boundingBox()]);
  expect(after.map((box) => box?.y)).toEqual(before.map((box) => box?.y));
  await pad.getByRole("button", { name: "1", exact: true }).tap();
  await expect(formula).toHaveValue("2d6+1");
  await expect(page.locator("#formula-error")).toHaveCount(0);

  await pad.getByRole("button", { name: "Roll", exact: true }).tap();
  await expect(log(page)).toContainText("total 4");
  await pad.getByRole("button", { name: "3", exact: true }).tap();
  await expect(formula).toHaveValue("3");
});

test("the header gives the character its full name, with icon buttons beside it", async ({
  page,
}) => {
  await openSeeded(
    page,
    {
      characters: {
        active: "throkmaren",
        characters: [{ name: "throkmaren", vars: {}, presets: {} }],
      },
    },
    "throkmaren",
  );
  const name = page.getByRole("button", { name: "Character: throkmaren" }).locator(".truncate");
  await expect(name).toHaveText("throkmaren");
  expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  for (const label of ["Commands", "Settings"]) {
    const button = page.getByRole("button", { name: label, exact: true });
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  await expectNoPageScroll(page);
});

test("the formula field doesn't take focus on load, so no system keyboard covers the keypad", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("group", { name: "Dice keypad" })).toBeVisible();
  await expect(page.getByLabel("Formula")).not.toBeFocused();
});

test("a one-group roll keeps its total on the dice's line", async ({ page }) => {
  await script(page, [6, 3], [6, 1], [6, 6], [6, 2], [6, 5], [6, 4], [6, 6], [6, 2]);
  await page.goto("/");
  await rollOnce(page, "8d6");
  const entry = log(page).getByRole("treeitem").first();
  await expect(entry).toContainText("total 29");
  const dice = await entry.locator("[data-term]").boundingBox();
  const total = await entry.getByText("total").boundingBox();
  expect(dice).not.toBeNull();
  expect(total).not.toBeNull();
  if (!dice || !total) return;
  expect(total.y).toBeLessThan(dice.y + dice.height);
});

const middleOf = (box: { y: number; height: number }): number => box.y + box.height / 2;

async function offCentre(mark: Locator, total: Locator): Promise<number> {
  const [markBox, totalBox] = await Promise.all([mark.boundingBox(), total.boundingBox()]);
  if (!markBox || !totalBox) return Number.POSITIVE_INFINITY;
  return Math.abs(middleOf(markBox) - middleOf(totalBox)) / (totalBox.height / 2);
}

test("the natural 20 badge and the crit total sit on the total's line", async ({ page }) => {
  await script(page, [20, 20], [8, 5]);
  await page.goto("/");
  await page.getByRole("button", { name: /^Character:/u }).tap();
  const sheet = page.getByRole("dialog", { name: "Characters and presets" });
  await sheet.getByRole("button", { name: "New character" }).tap();
  const dialog = page.getByRole("dialog", { name: "New character" });
  await dialog.getByLabel("Name").fill("valeros");
  await dialog.getByLabel("Game system").selectOption("pf2e");
  await dialog.getByRole("button", { name: "Create" }).tap();
  await expect(dialog).toBeHidden();
  await expect(sheet).toBeHidden();

  await rollOnce(page, "d20+7, 1d8+4");
  const totals = log(page).locator("[data-total]");
  await expect(totals).toHaveCount(2);
  const [badge, crit] = await Promise.all([
    offCentre(log(page).getByText("Natural 20", { exact: true }), totals.nth(0)),
    offCentre(log(page).locator("[data-crit-total]"), totals.nth(1)),
  ]);
  expect(badge).toBeLessThan(1);
  expect(crit).toBeLessThan(1);
});

async function expectFullyOpen(sheet: Locator): Promise<void> {
  await expect
    .poll(async () => {
      const box = await sheet.boundingBox();
      return box?.x;
    })
    .toBe(0);
}

async function drag(
  page: Page,
  from: { x: number; y: number },
  dx: number,
  dy: number,
  steps = 12,
) {
  const cdp = await page.context().newCDPSession(page);
  const point = (i: number) => [
    { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps, id: 1 },
  ];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(i) });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

async function openSlideOver(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /^Character:/ }).tap();
  const sheet = page.getByRole("dialog", { name: "Characters and presets" });
  await expect(sheet).toBeVisible();
  await expectFullyOpen(sheet);
  const box = await sheet.boundingBox();
  if (!box) throw new Error("no slide-over");
  return { sheet, box, from: { x: box.x + box.width * 0.7, y: box.y + box.height * 0.5 } };
}

test.describe("swipe left to close the slide-over", () => {
  test("a left drag past a third closes it", async ({ page }) => {
    const { sheet, box, from } = await openSlideOver(page);
    await drag(page, from, -box.width * 0.45, 0);
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Character:/ })).toBeFocused();
  });

  test("a short slow drag springs back, and a vertical drag doesn't move it", async ({ page }) => {
    const { sheet, box, from } = await openSlideOver(page);
    await drag(page, from, -box.width * 0.15, 0, 20);
    await expect(sheet).toBeVisible();
    await expectFullyOpen(sheet);

    await drag(page, from, -10, -200);
    await expect(sheet).toBeVisible();
    expect(await sheet.evaluate((el) => el.getBoundingClientRect().left)).toBe(0);
  });

  test("the close button, tapping outside and Escape still close it", async ({ page }) => {
    const { sheet } = await openSlideOver(page);
    const button = page.getByRole("button", { name: /^Character:/ });
    await sheet.getByRole("button", { name: "Close" }).tap();
    await expect(sheet).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.tap();
    await expectFullyOpen(sheet);
    const viewport = page.viewportSize();
    await page.touchscreen.tap((viewport?.width ?? 390) - 10, (viewport?.height ?? 800) / 2);
    await expect(sheet).toHaveCount(0);

    await button.tap();
    await expectFullyOpen(sheet);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });
});

test("dialogs fit a small phone and scroll to their last button", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await expectEveryDialogFits(page);
});

test("dialogs fit a sideways phone and scroll to their last button", async ({ page }) => {
  await page.setViewportSize({ width: 734, height: 343 });
  await expectEveryDialogFits(page);
});

test("the keypad's keys never overlap on the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const pad = page.getByRole("group", { name: "Dice keypad" });
  await expect(pad).toBeVisible();
  expect(await overlappingButtons(pad)).toBe(0);
  expect(await rightEdge(pad.getByRole("button", { name: "d100" }))).toBeLessThanOrEqual(304);
});

test("Jump to newest clears a four-digit total on the smallest phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await rollOnce(page, "d4+1000");
  await rollMany(page, 6);
  await page.locator("[data-roll-scroll]").evaluate((el) => {
    el.scrollTop = 0;
  });
  const jump = page.getByRole("button", { name: "Jump to newest" });
  await expect(jump).toBeVisible();
  expect(await rightEdge(jump)).toBeLessThan(
    await leftEdge(log(page).locator("[data-total]").first()),
  );
});
