import { expect, test } from "@playwright/test";

import { expectClean } from "./axe";
import { pressInPanel, rollOnce, script } from "./helpers";
import { log } from "./layout";

test("clearing the roll log can be undone", async ({ page }) => {
  await script(page, [20, 9]);
  await page.goto("/");
  const formula = page.getByRole("textbox", { name: "Formula" });
  await formula.fill("d20");
  await page.keyboard.press("Enter");
  await expect(log(page)).toContainText("9");

  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(log(page)).toBeHidden();

  const notice = page.getByRole("status").filter({ hasText: "Roll log cleared." });
  await expect(notice).toBeVisible();
  await expectClean(page);
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(log(page)).toContainText("9");
  await expect(notice).toBeHidden();
});

test("undoing a clear brings back the latest roll big, not one picked before it", async ({
  page,
}) => {
  await page.goto("/");
  await rollOnce(page, "d20");
  await rollOnce(page, "d6");
  const earlier = page.getByRole("region", { name: "Earlier roll" });
  await log(page).getByRole("treeitem").first().click();
  await expect(earlier).toBeVisible();
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(log(page).getByRole("treeitem")).toHaveCount(2);
  await expect(earlier).toHaveCount(0);
});

test("removing a variable can be undone", async ({ page }) => {
  await page.goto("/");
  await pressInPanel(page, "New variable");
  const dialog = page.getByRole("dialog", { name: "New variable" });
  await dialog.getByLabel("Name").fill("str");
  await dialog.getByLabel("Value").fill("4");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Edit @str 4" }).click();
  const edit = page.getByRole("dialog", { name: "Edit @str" });
  await edit.getByRole("button", { name: "Remove" }).click();
  await edit.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByRole("button", { name: "Edit @str 4" })).toHaveCount(0);

  const notice = page.getByRole("status").filter({ hasText: "Removed @str." });
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Edit @str 4" })).toBeVisible();
});
