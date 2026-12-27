import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { expectClean } from "./axe";
import { rollOnce, script } from "./helpers";
import {
  expectDialogFits,
  expectNewestAboveFormulaBar,
  expectNoPageScroll,
  gapUnderLog,
  leftEdge,
  log,
  said,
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
  await expect(said(page, "total 12")).toHaveCount(1);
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
    const rolls = await log(page).boundingBox();
    expect(rolls && viewport && rolls.height / viewport.height).toBeGreaterThanOrEqual(0.45);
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
  await expect(log(page)).toContainText("attack d20+5");
  await expect(said(page, "total 12")).toHaveCount(1);
  await expectNewestAboveFormulaBar(page, "attack");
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
  await expect(said(page, "total 6")).toHaveCount(1);

  await expect(formula).toHaveValue("2d6");
  await pad.getByRole("button", { name: "Roll", exact: true }).tap();
  await expect(said(page, "total 8")).toHaveCount(1);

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
  await expect(said(page, "total 4")).toHaveCount(1);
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
  await expect(entry).toHaveAccessibleName(/total 29/u);
  const dice = await entry.locator("[data-die]").last().boundingBox();
  const total = await entry.locator("[data-total]").boundingBox();
  expect(dice).not.toBeNull();
  expect(total).not.toBeNull();
  if (!dice || !total) return;
  expect(total.y).toBeLessThan(dice.y + dice.height);
});

const bottomEdge = async (item: Locator): Promise<number> =>
  item.evaluate((el) => el.getBoundingClientRect().bottom);

const topEdge = async (item: Locator): Promise<number> =>
  item.evaluate((el) => el.getBoundingClientRect().top);

const middleOf = (box: { y: number; height: number }): number => box.y + box.height / 2;

async function offCentre(mark: Locator, total: Locator): Promise<number> {
  const [markBox, totalBox] = await Promise.all([mark.boundingBox(), total.boundingBox()]);
  if (!markBox || !totalBox) return Number.POSITIVE_INFINITY;
  return Math.abs(middleOf(markBox) - middleOf(totalBox)) / (totalBox.height / 2);
}

test("each badge sits with its own roll, and the crit total on the total's line", async ({
  page,
}) => {
  await script(page, [20, 20], [8, 5], [6, 1]);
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
  expect(await offCentre(log(page).locator("[data-crit-total]"), totals.nth(1))).toBeLessThan(1);
  const badge = log(page).getByText("Natural 20", { exact: true });
  const [bottomOfBadge, bottomOfFirstRoll] = await Promise.all([
    bottomEdge(badge),
    bottomEdge(totals.nth(0)),
  ]);
  expect(bottomOfBadge).toBeLessThan(bottomOfFirstRoll);

  await rollOnce(page, "d6");
  await expect(totals).toHaveCount(3);
  expect(await offCentre(badge, totals.nth(0))).toBeLessThan(1);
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
  expect(await rightEdge(pad.getByRole("button", { name: "d100" }))).toBeLessThanOrEqual(308);
});

function shortcutsStayApart(phone: string, width: number, height: number): void {
  test(`presets, New preset and variables never overlap on ${phone}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const presets = {
      "a-really-long-preset-name-here": "2d6+1d8+@dex",
      "fire-bolt": "d20+@dex",
      "sneak-attack": "2d6",
    };
    const aria = { name: "aria", title: "Aria", vars: { dex: 2, prof: 3, str: 4 }, presets };
    await openSeeded(page, { characters: { active: "aria", characters: [aria] } }, "fire-bolt");
    const row = page.locator("[data-shortcuts]");
    await expect(row.getByRole("button")).toHaveCount(7);
    expect(await overlappingButtons(row)).toBe(0);
    await expect(row.getByText("2d6+1d8+@dex")).toBeInViewport({ ratio: 1 });
  });
}

test.describe("the shortcut row", () => {
  shortcutsStayApart("the smallest phone", 320, 568);
  shortcutsStayApart("a short phone", 390, 664);
  shortcutsStayApart("a sideways phone", 734, 343);
  shortcutsStayApart("a large sideways phone", 932, 430);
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

test("the big roll sits just above the preset buttons, however short the log", async ({ page }) => {
  await openWithPresets(page, 3);
  await rollOnce(page, "d6");
  await expect(async () => {
    expect(await gapUnderLog(page)).toBeLessThanOrEqual(8);
  }).toPass({ timeout: 5000 });
  await rollMany(page, 8);
  await expect(async () => {
    expect(await gapUnderLog(page)).toBeLessThanOrEqual(8);
  }).toPass({ timeout: 5000 });
  await page.locator("[data-roll-scroll]").evaluate((el) => {
    el.scrollTo({ top: 0 });
  });
  await expect(log(page).getByRole("treeitem").first()).toBeInViewport({ ratio: 1 });
});

function recordStyles(): void {
  const set: unknown[][] = [];
  const proto = CSSStyleDeclaration.prototype;
  Object.assign(globalThis, { stylesSet: set });
  Reflect.set(
    proto,
    "setProperty",
    new Proxy(Reflect.get(proto, "setProperty"), {
      apply(target, self, args) {
        set.push(args);
        const done: unknown = Reflect.apply(target, self, args);
        return done;
      },
    }),
  );
}

const sizesTried =
  "stylesSet.splice(0).filter(([name]) => name === '--fit').map(([, size]) => size)";

function noteRowsAsTheyJoin(): void {
  const { dataset } = document.documentElement;
  new MutationObserver(() => {
    const row = document.querySelector("[data-draw-when-idle] .log-row");
    if (row) dataset.joined ??= row.matches("[data-drawn]") ? "drawn" : "waiting";
  }).observe(document.body, { childList: true, subtree: true });
}

async function hiddenPartOfBigRoll(page: Page): Promise<number[]> {
  const hidden = await page.locator("[data-rolls] .scroll-fade").evaluate(async (el) => {
    await Promise.all(el.getAnimations({ subtree: true }).map(async (a) => a.finished));
    return [el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth];
  });
  return hidden;
}

function showsBigRollWhole(phone: string, width: number, height: number): void {
  test(`the big roll shows whole on ${phone}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openWithPresets(page, 3);
    await rollOnce(page, "d20+5 # attack, 2d8+3 # damage");
    await expect(log(page).locator("[data-total]")).toHaveCount(2);
    expect(await hiddenPartOfBigRoll(page)).toStrictEqual([0, 0]);
    await rollOnce(page, "8d6+4");
    await expect(log(page).locator("[data-total]")).toHaveCount(3);
    expect(await hiddenPartOfBigRoll(page)).toStrictEqual([0, 0]);
  });
}

test.describe("the big roll", () => {
  showsBigRollWhole("a short phone", 390, 664);
  showsBigRollWhole("a tall phone", 430, 932);
  showsBigRollWhole("a sideways phone", 734, 343);

  test("a natural 20 shows at full size, though its total stamps in larger", async ({ page }) => {
    await page.setViewportSize({ width: 430, height: 932 });
    await script(page, [20, 20], [8, 5]);
    await openWithPresets(page, 3);
    await rollOnce(page, "d20+7 # attack, d8+4 # damage");
    const box = page.locator("[data-mood=hit] .scroll-fade");
    await expect(box).toHaveCSS("--fit", "1");
    expect(await hiddenPartOfBigRoll(page)).toStrictEqual([0, 0]);
  });

  test("Back to latest keeps clear of an earlier roll's total", async ({ page }) => {
    await openWithPresets(page, 3);
    await rollOnce(page, "d20+13");
    await rollOnce(page, "d6");
    await log(page).getByRole("treeitem").first().tap();
    const earlier = page.getByRole("region", { name: "Earlier roll" });
    const total = earlier.locator("[data-total]");
    const back = earlier.getByRole("button", { name: "Back to latest" });
    await expect(back).toBeInViewport({ ratio: 1 });
    expect(await bottomEdge(back)).toBeLessThanOrEqual(await topEdge(total));
    await page.setViewportSize({ width: 320, height: 568 });
    expect(await bottomEdge(back)).toBeLessThanOrEqual(await topEdge(total));
  });

  test("a roll that can't fit tries two sizes at most, and a long list only one", async ({
    page,
  }) => {
    await page.addInitScript(recordStyles);
    await openWithPresets(page, 3);
    const totals = log(page).locator("[data-total]");
    await rollOnce(page, "18x 4d6");
    await expect(totals).toHaveCount(18);
    expect(await page.evaluate(sizesTried)).toStrictEqual(["1", "0.42"]);
    await rollOnce(page, "100x 4d6");
    await expect(page.locator("[data-many] [data-total]")).toHaveCount(100);
    await expect(page.locator(".big-roll-one:not([data-drawn])")).toHaveCount(0);
    expect(await page.evaluate(sizesTried)).toStrictEqual(["0.42"]);
  });

  test("a second roll full of dice tries only the size it ends up at", async ({ page }) => {
    await page.addInitScript(recordStyles);
    await openWithPresets(page, 3);
    const roll = page.locator("[data-rolls]");
    await rollOnce(page, "10x 6d6");
    await expect(roll.locator("[data-total]")).toHaveCount(10);
    await page.evaluate(sizesTried);
    await rollOnce(page, "11x 6d6");
    await expect(roll.locator("[data-total]")).toHaveCount(11);
    expect(await page.evaluate(sizesTried)).toStrictEqual(["0.42"]);
  });

  test("a roll full of dice moves only the dice in view", async ({ page }) => {
    await openWithPresets(page, 3);
    await rollOnce(page, "10x 6d6");
    const rolls = page.locator(".big-roll-one");
    await expect(rolls).toHaveCount(10);
    await expect(rolls.first().locator(".die").first()).toHaveCSS("animation-name", "die-land");
    await expect(rolls.last()).not.toBeInViewport();
    await expect(rolls.last().locator(".die").first()).toHaveCSS("animation-name", "none");
  });

  test("the roll before joins the feed already drawn", async ({ page }) => {
    await openWithPresets(page, 3);
    await rollOnce(page, "d6");
    await expect(log(page).locator("[data-total]")).toHaveCount(1);
    await page.evaluate(noteRowsAsTheyJoin);
    await rollOnce(page, "d8");
    await expect(log(page).locator("[data-total]")).toHaveCount(2);
    await expect(page.locator("html")).toHaveAttribute("data-joined", "drawn");
  });

  test("a long sum wraps, so all of it shows", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await script(page, [20, 3]);
    await openWithPresets(page, 3);
    await rollOnce(page, "d20+1+2+3+4+5+6+7+8+9");
    const sum = page.locator(".big-roll-sign");
    await expect(sum).toHaveText("+ 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9");
    expect(await rightEdge(sum)).toBeLessThanOrEqual(
      await leftEdge(page.locator(".big-roll-result")),
    );
    expect(await hiddenPartOfBigRoll(page)).toStrictEqual([0, 0]);
  });

  test("fades at the edge when it can't fit every roll, and scrolls to the last one", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openWithPresets(page, 3);
    await rollOnce(page, "10x d20+5");
    const box = page.locator("[data-rolls] .scroll-fade");
    const totals = log(page).locator("[data-total]");
    await expect(totals).toHaveCount(10);
    await expect(box).toHaveAttribute("data-edge-bottom", "");
    await expect(box).not.toHaveAttribute("data-edge-top", "");
    await box.evaluate((el) => {
      el.scrollTo({ top: el.scrollHeight });
    });
    await expect(totals.last()).toBeInViewport({ ratio: 1 });
    await expect(box).toHaveAttribute("data-edge-top", "");
    await expect(box).not.toHaveAttribute("data-edge-bottom", "");
  });
});

function hidesKeypadSideways(phone: string, width: number, height: number): void {
  test(`${phone} held sideways hides the keypad until asked, and keeps the upright setting`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openWithPresets(page, 3);
    const pad = page.getByRole("group", { name: "Dice keypad" });
    const toggle = page.getByRole("button", { name: "Keypad" });
    const rollKey = pad.getByRole("button", { name: "Roll", exact: true });
    await rollOnce(page, "d6");
    await expect(pad).toHaveCount(0);
    await expect(log(page).getByRole("treeitem").last()).toBeInViewport({ ratio: 1 });

    await toggle.tap();
    await expect(rollKey).toBeInViewport({ ratio: 1 });
    await expectNoPageScroll(page);
    await pad.getByRole("button", { name: "d20", exact: true }).tap();
    await rollKey.tap();
    await expect(pad).toHaveCount(0);
    await expect(toggle).toBeFocused();
    await expect(log(page).locator("[data-total]")).toHaveCount(2);
    await expect(log(page).locator("[data-total]").last()).toBeInViewport({ ratio: 1 });

    await page.getByLabel("Formula").fill("d20+@nope");
    await toggle.tap();
    await rollKey.tap();
    await expect(page.locator("#formula-error")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Roll", exact: true })).toBeInViewport({
      ratio: 1,
    });

    await toggle.tap();
    await expect(page.locator("#formula-error")).toHaveCount(0);
    await expect(rollKey).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 390, height: 664 });
    await expect(page.getByRole("list", { name: "Preset shortcuts" })).toBeVisible();
    await expect(pad).toBeVisible();
    await page.setViewportSize({ width, height });
    await expect(pad).toHaveCount(0);
  });
}

test.describe("held sideways", () => {
  hidesKeypadSideways("a small phone", 667, 325);
  hidesKeypadSideways("a large phone", 814, 370);
});
