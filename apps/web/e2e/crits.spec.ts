import { expect, type Page, test } from "@playwright/test";

import { axe } from "./axe";

const log = (page: Page) => page.getByRole("tree", { name: "Roll log" });

async function newCharacter(page: Page, name: string, system?: string, critRange?: string) {
  await page.getByRole("button", { name: "New character" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill(name);
  if (system) await dialog.getByLabel("Game system").selectOption(system);
  if (critRange) await dialog.getByLabel("Crit range").fill(critRange);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
}

const script = (page: Page, dice: [number, number][]) =>
  page.addInitScript(
    (draws) =>
      Object.assign(window, {
        __rollinDice: draws.map(([sides, face]) => ({ sides, face })),
      }),
    dice,
  );

test.describe("D&D 5e checks and crits", () => {
  test("a natural 20 attack doubles the damage dice that follow", async ({ page }) => {
    await script(page, [
      [20, 20],
      [8, 6],
      [8, 5],
    ]);
    await page.goto("/");
    await newCharacter(page, "aria", "dnd5e");

    await page.getByLabel("Formula").fill("d20+5, 1d8+3");
    await page.getByLabel("Formula").press("Enter");

    const result = log(page);
    await expect(result).toContainText("Critical hit");
    await expect(result).toContainText("Dice doubled");
    await expect(result).toContainText("6 5 + 3");
    await expect(result).toContainText("total 25");
    await expect(result).toContainText("total 14");
    await expect(page.getByRole("status")).toHaveText(
      "Rolled d20+5, 1d8+3: total 25, critical hit, total 14, damage dice doubled",
    );

    const results = await (await axe(page)).analyze();
    expect(results.violations).toEqual([]);
  });

  test("a natural 1 is a critical miss and leaves the damage alone", async ({ page }) => {
    await script(page, [
      [20, 1],
      [8, 4],
    ]);
    await page.goto("/");
    await newCharacter(page, "aria", "dnd5e");
    await page.getByLabel("Formula").fill("d20+5, 1d8+3");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("Critical miss");
    await expect(log(page)).not.toContainText("Dice doubled");
    await expect(page.getByRole("status")).toContainText("critical miss");
  });

  test("a natural 20 on a check with no damage is not a critical hit", async ({ page }) => {
    await script(page, [[20, 20]]);
    await page.goto("/");
    await newCharacter(page, "aria", "dnd5e");
    await page.getByLabel("Formula").fill("d20+5");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("total 25");
    await expect(log(page)).not.toContainText("Critical");
    await expect(log(page)).toContainText("Natural 20");
    await expect(page.getByRole("status")).toHaveText("Rolled d20+5: total 25, natural 20");
  });

  test("a crit range of 19 makes a 19 a critical hit", async ({ page }) => {
    await script(page, [
      [20, 19],
      [8, 2],
      [8, 5],
    ]);
    await page.goto("/");
    await newCharacter(page, "aria", "dnd5e", "19");
    await page.getByLabel("Formula").fill("d20+5, 1d8+3");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("Critical hit");
    await expect(log(page)).toContainText("2 5 + 3");
  });

  test("a character with no game system never shows crits", async ({ page }) => {
    await script(page, [
      [20, 20],
      [8, 6],
    ]);
    await page.goto("/");
    await page.getByLabel("Formula").fill("d20+5, 1d8+3");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("total 25");
    await expect(log(page)).toContainText("total 9");
    await expect(log(page)).not.toContainText("Critical");
    await expect(log(page)).not.toContainText("Dice doubled");
  });

  test("a crit range outside 2 to 20 is refused", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "New character" }).click();
    const dialog = page.getByRole("dialog");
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
    await script(page, [
      [20, 20],
      [20, 1],
    ]);
    await page.goto("/");
    await page.getByLabel("Formula").fill("d20+5");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("Natural 20");
    await expect(log(page)).not.toContainText("Critical hit");

    await page.getByLabel("Formula").fill("d20+5");
    await page.getByLabel("Formula").press("Enter");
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

test.describe("the natural 20 moment", () => {
  test("the total stamps in on a fresh natural 20, and only then", async ({ page }) => {
    await script(page, [
      [20, 20],
      [20, 7],
    ]);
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
    await script(page, [[20, 20]]);
    await page.goto("/");
    await page.getByLabel("Formula").fill("d20+5");
    await page.getByLabel("Formula").press("Enter");
    await expect(page.locator("[data-total][data-moment]")).toHaveCount(1);
    expect(await momentsOn(page)).toStrictEqual([[]]);
  });
});

test.describe("Pathfinder 2e crits", () => {
  test("damage shows its critical hit total beside the normal one", async ({ page }) => {
    await script(page, [
      [20, 20],
      [8, 5],
    ]);
    await page.goto("/");
    await page.getByRole("button", { name: "New character" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("valeros");
    await dialog.getByLabel("Game system").selectOption("pf2e");
    await expect(dialog.getByLabel("Crit range")).toBeHidden();
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();

    await page.getByLabel("Formula").fill("d20+7, 1d8+4");
    await page.getByLabel("Formula").press("Enter");

    const result = log(page);
    await expect(result).not.toContainText("Critical hit");
    await expect(result).not.toContainText("Dice doubled");
    await expect(result.locator("[data-crit-total]")).toHaveCount(1);
    await expect(result.locator("[data-crit-total]")).toHaveText("crit 18");
    await expect(page.getByRole("status")).toHaveText(
      "Rolled d20+7, 1d8+4: total 27, natural 20, total 9, critical hit 18",
    );

    const checker = await axe(page);
    const results = await checker.analyze();
    expect(results.violations).toEqual([]);
  });
});
