import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { expectClean } from "./axe";
import { newCharacter, pressInPanel, rollOnce, script } from "./helpers";
import { log, said } from "./layout";

test.describe("D&D 5e checks and crits", () => {
  test("a natural 20 attack doubles the damage dice that follow, and a natural 1 leaves them alone", async ({
    page,
  }) => {
    await script(page, [20, 20], [8, 6], [8, 5], [20, 1], [8, 4]);
    await page.goto("/");
    await newCharacter(page, "aria", "dnd5e");

    await rollOnce(page, "d20+5, 1d8+3");

    const result = log(page);
    await expect(result).toContainText("Critical hit");
    await expect(result).toContainText("Dice doubled");
    await expect(result).toContainText("6 5 + 3");
    await expect(said(page, "total 25")).toHaveCount(1);
    await expect(said(page, "total 14")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText(
      "Rolled d20+5, 1d8+3: total 25, critical hit, total 14, damage dice doubled",
    );

    await rollOnce(page, "d20+5, 1d8+3");
    const miss = result.getByRole("treeitem").nth(1);
    await expect(miss).toContainText("Critical miss");
    await expect(miss).not.toContainText("Dice doubled");
    await expect(page.getByRole("status")).toContainText("critical miss");

    await expectClean(page);
  });

  test("a natural 20 on a check with no damage is not a critical hit", async ({ page }) => {
    await script(page, [20, 20]);
    await page.goto("/");
    await newCharacter(page, "aria", "dnd5e");
    await rollOnce(page, "d20+5");
    await expect(said(page, "total 25")).toHaveCount(1);
    await expect(log(page)).not.toContainText("Critical");
    await expect(log(page)).toContainText("Natural 20");
    await expect(page.getByRole("status")).toHaveText("Rolled d20+5: total 25, natural 20");
  });

  test("a character with no game system never shows crits", async ({ page }) => {
    await script(page, [20, 20], [8, 6]);
    await page.goto("/");
    await rollOnce(page, "d20+5, 1d8+3");
    await expect(said(page, "total 25")).toHaveCount(1);
    await expect(said(page, "total 9")).toHaveCount(1);
    await expect(log(page)).not.toContainText("Critical");
    await expect(log(page)).not.toContainText("Dice doubled");
  });

  test("a crit range outside 2 to 20 is refused", async ({ page }) => {
    await page.goto("/");
    await pressInPanel(page, "New character");
    const dialog = page.getByRole("dialog", { name: "New character" });
    await dialog.getByLabel("Name").fill("aria");
    await expect(dialog).toContainText("Pick a game system to apply its crit rules.");
    await expect(dialog).not.toContainText("Under D&D 5e");
    await dialog.getByLabel("Game system").selectOption("dnd5e");
    await expect(dialog).toContainText("Under D&D 5e a natural 20 on an attack");
    await dialog.getByLabel("Crit range").fill("1");
    await expect(dialog).toContainText("crit range is a whole number from 2 to 20");
    await expect(dialog.getByRole("button", { name: "Create" })).toBeDisabled();
  });
});

test.describe("naturals without a game system", () => {
  test("a natural 20 or 1 on a lone d20 is marked, with no crit rules applied", async ({
    page,
  }) => {
    await script(page, [20, 20], [20, 1]);
    await page.goto("/");
    await rollOnce(page, "d20+5");
    await expect(log(page)).toContainText("Natural 20");
    await expect(log(page)).not.toContainText("Critical hit");

    await rollOnce(page, "d20+5");
    await expect(log(page)).toContainText("Natural 1");
  });
});

async function momentsOn(page: Page): Promise<string[][]> {
  const names = await page
    .locator("[data-total]")
    .evaluateAll((totals) =>
      totals.map((total) =>
        total.getAnimations().map((a) => (a instanceof CSSAnimation ? a.animationName : "other")),
      ),
    );
  return names;
}

const inkOf = async (item: Locator, property: string): Promise<string> =>
  item.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);

test.describe("the natural 20 moment", () => {
  test("an exploded die keeps its own mark on the filled background", async ({ page }) => {
    await script(page, [20, 20], [6, 6], [6, 2], [20, 20], [7, 7], [7, 2]);
    await page.goto("/");
    await rollOnce(page, "d20+5, 1d6!");
    const big = page.locator('.big-roll[data-mood="hit"]');
    const fill = await inkOf(big, "background-color");
    const inner = big.locator(".die-inner");
    await expect(inner).toHaveCount(1);
    await expect(inner).toBeVisible();
    expect(await inkOf(inner, "stroke")).toBe(fill);

    await rollOnce(page, "d20+5, 1d7!");
    const plain = big.locator('.die-plain[data-mark="exploded"]');
    await expect(plain).toHaveCount(1);
    expect(await inkOf(plain, "box-shadow")).toContain(fill);
    expect(await inkOf(plain, "border-color")).not.toBe(fill);
  });

  test("the total stamps in on a fresh natural 20, and only then", async ({ page }) => {
    await script(page, [20, 20], [20, 7]);
    await page.goto("/");
    const formula = page.getByLabel("Formula");
    await formula.fill("d20+5");
    await formula.press("Enter");
    await expect(page.locator("[data-total][data-moment]")).toHaveCount(1);
    expect(await momentsOn(page)).toStrictEqual([["crit-stamp"]]);

    await formula.fill("d20+5");
    await formula.press("Enter");
    await expect(page.locator("[data-total]")).toHaveCount(2);
    expect(await momentsOn(page)).toStrictEqual([[], []]);
  });

  test("stays still when the player asks for reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await script(page, [20, 20]);
    await page.goto("/");
    await rollOnce(page, "d20+5");
    await expect(page.locator("[data-total][data-moment]")).toHaveCount(1);
    expect(await momentsOn(page)).toStrictEqual([[]]);
  });
});

test.describe("Pathfinder 2e crits", () => {
  test("damage shows its critical hit total beside the normal one", async ({ page }) => {
    await script(page, [20, 20], [8, 5]);
    await page.goto("/");
    await pressInPanel(page, "New character");
    const dialog = page.getByRole("dialog", { name: "New character" });
    await dialog.getByLabel("Name").fill("valeros");
    await dialog.getByLabel("Game system").selectOption("pf2e");
    await expect(dialog.getByLabel("Crit range")).toBeHidden();
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();

    await rollOnce(page, "d20+7, 1d8+4");

    const result = log(page);
    await expect(result).not.toContainText("Critical hit");
    await expect(result).not.toContainText("Dice doubled");
    await expect(result.locator("[data-crit-total]")).toHaveCount(1);
    await expect(result.locator("[data-crit-total]")).toHaveText("crit 18");
    await expect(page.getByRole("status")).toHaveText(
      "Rolled d20+7, 1d8+4: total 27, natural 20, total 9, crit 18",
    );

    await expectClean(page);
  });
});
