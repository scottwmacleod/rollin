import { expect, test } from "@playwright/test";

import { axe } from "./axe";

test("formula help opens from the keyboard and puts an example in the box", async ({ page }) => {
  await page.goto("/");
  const formula = page.getByRole("combobox", { name: "Formula" });
  await expect(formula).toBeFocused();

  await page.keyboard.press("Control+/");
  const help = page.getByRole("dialog", { name: "Formula help" });
  await expect(help).toBeVisible();
  await expect(help.getByRole("heading", { name: "Keep and drop" })).toBeVisible();
  const checker = await axe(page);
  const results = await checker.analyze();
  expect(results.violations).toEqual([]);

  await help.getByRole("button", { name: "Use 4d6kh3" }).click();
  await expect(help).toBeHidden();
  await expect(formula).toHaveValue("4d6kh3");
  await expect(formula).toBeFocused();
});

test("formula help opens from the header and from the palette", async ({ page }) => {
  await page.goto("/");
  const help = page.getByRole("dialog", { name: "Formula help" });

  await page.getByRole("button", { name: /^Help/u }).click();
  await expect(help).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();

  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Command palette" }).getByRole("combobox").fill("help");
  await page.keyboard.press("Enter");
  await expect(help).toBeVisible();
});
