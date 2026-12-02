import { expect, test } from "@playwright/test";

import { axe } from "./axe";

test("clearing the roll log can be undone", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(globalThis, { __rollinDice: [{ sides: 20, face: 9 }] }),
  );
  await page.goto("/");
  const formula = page.getByRole("combobox", { name: "Formula" });
  await formula.fill("d20");
  await page.keyboard.press("Enter");
  const log = page.getByRole("tree", { name: "Roll log" });
  await expect(log).toContainText("9");

  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(log).toBeHidden();

  const notice = page.getByRole("status").filter({ hasText: "Roll log cleared." });
  await expect(notice).toBeVisible();
  const checker = await axe(page);
  const results = await checker.analyze();
  expect(results.violations).toEqual([]);
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(log).toContainText("9");
  await expect(notice).toBeHidden();
});

test("removing a variable can be undone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New variable" }).click();
  const dialog = page.getByRole("dialog", { name: "New variable" });
  await dialog.getByLabel("Name").fill("str");
  await dialog.getByLabel("Value").fill("4");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Edit @str" }).click();
  const edit = page.getByRole("dialog", { name: "Edit @str" });
  await edit.getByRole("button", { name: "Remove" }).click();
  await edit.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByRole("button", { name: "Edit @str" })).toHaveCount(0);

  const notice = page.getByRole("status").filter({ hasText: "Removed @str." });
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Edit @str" })).toBeVisible();
});
