import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  closePanel,
  newCharacter,
  pressInPanel,
  presetRow,
  savePreset,
  setVariable,
} from "./helpers";
import { log } from "./layout";

const PARTS = ["app", "characters", "presets"] as const;

async function resetRenders(page: Page): Promise<void> {
  await page.evaluate((parts) => {
    for (const part of parts) Reflect.set(globalThis, `__rollinRenders_${part}`, 0);
  }, PARTS);
}

async function renders(page: Page): Promise<Record<string, number>> {
  const counts = await page.evaluate(
    (parts) =>
      Object.fromEntries(
        parts.map((part) => [part, Number(Reflect.get(globalThis, `__rollinRenders_${part}`))]),
      ),
    PARTS,
  );
  return counts;
}

const NONE = { app: 0, characters: 0, presets: 0 };

test("typing in the formula box redraws nothing outside it", async ({ page }) => {
  await page.goto("/");
  await resetRenders(page);
  await savePreset(page, { name: "stab", formula: "d6" });
  const saved = await renders(page);
  expect(saved.app).toBeGreaterThan(0);
  expect(saved.presets).toBeGreaterThan(0);

  const formula = page.getByRole("textbox", { name: "Formula" });
  await formula.fill("1d20");
  await formula.press("Enter");
  await expect(log(page).getByRole("treeitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Keypad" }).click();
  await expect(page.getByRole("group", { name: "Dice keypad" })).toBeVisible();
  await formula.focus();

  await resetRenders(page);
  await formula.fill("");
  await page.keyboard.type("sta");
  await expect(page.getByRole("option", { name: "stab" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Tab");
  await expect(formula).toHaveValue("stab");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Backspace");
  await expect(formula).toHaveValue("stb");
  await page.getByRole("button", { name: "all clear" }).click();
  await page.getByRole("button", { name: "d8", exact: true }).click();
  await expect(formula).toHaveValue("d8");
  expect(await renders(page)).toStrictEqual(NONE);
});

test("rolling and opening a dialog leave the characters and presets alone", async ({ page }) => {
  await page.goto("/");
  await savePreset(page, { name: "stab", formula: "d6" });
  const rows = log(page).getByRole("treeitem");
  const formula = page.getByRole("textbox", { name: "Formula" });

  await resetRenders(page);
  await formula.fill("1d20");
  await formula.press("Enter");
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: /^stab/u }).click();
  await expect(rows).toHaveCount(2);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await renders(page)).toMatchObject({ characters: 0, presets: 0 });

  await page.setViewportSize({ width: 500, height: 800 });
  const chip = presetRow(page).getByRole("button", { name: /^stab/u });
  await expect(chip).toBeVisible();
  await resetRenders(page);
  await chip.click();
  await expect(rows).toHaveCount(3);
  expect(await renders(page)).toMatchObject({ characters: 0, presets: 0 });
});

test("a preset button rolls with the character and value on show, not older ones", async ({
  page,
}) => {
  await page.goto("/");
  await newCharacter(page, "aria");
  await setVariable(page, "str", "100");
  await savePreset(page, { name: "stab", formula: "1+@str", scope: "Every character" });
  await newCharacter(page, "bram");
  await setVariable(page, "str", "200");
  const rows = log(page).getByRole("treeitem");
  const stab = page.getByRole("button", { name: /^stab/u });

  await stab.click();
  await expect(rows.nth(0)).toHaveAccessibleName(/total 201/u);
  await pressInPanel(page, /^aria/u);
  await closePanel(page);
  await stab.click();
  await expect(rows.nth(1)).toHaveAccessibleName(/total 101/u);

  await page.getByRole("button", { name: /^Edit @str/u }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Value").fill("300");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await stab.click();
  await expect(rows.nth(2)).toHaveAccessibleName(/total 301/u);
});

test("every way to save a preset starts from the formula as it is now", async ({ page }) => {
  await page.goto("/");
  const formula = page.getByRole("textbox", { name: "Formula" });
  const dialog = page.getByRole("dialog", { name: "New preset" });
  async function startsFrom(text: string) {
    await expect(dialog.getByLabel("Formula")).toHaveValue(text);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }

  await formula.pressSequentially("1d4");
  await page.getByRole("button", { name: "New preset" }).click();
  await startsFrom("1d4");
  await formula.pressSequentially("+1");
  await page.getByRole("button", { name: "Save as preset" }).click();
  await startsFrom("1d4+1");
  await formula.pressSequentially("+2");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("new preset");
  await page.keyboard.press("Enter");
  await startsFrom("1d4+1+2");
  await page.setViewportSize({ width: 500, height: 800 });
  await formula.pressSequentially("+3");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Save as preset" }).click();
  await startsFrom("1d4+1+2+3");
});
