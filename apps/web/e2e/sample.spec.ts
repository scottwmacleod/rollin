import { expect, test } from "@playwright/test";

import { closePanel, openPanel, presetRow, stored } from "./helpers";
import { said } from "./layout";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.assign(globalThis, { rollinTestSample: true }));
});

test("a first visit opens on Mira, whose presets roll straight away and stay after a reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Character: Mira" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit @str 4" })).toBeVisible();
  const panel = await openPanel(page);
  await expect(panel.getByRole("button", { name: /^Mira/u })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(panel.getByRole("button", { name: /^default/u })).toBeVisible();
  await closePanel(page);

  await presetRow(page)
    .getByRole("button", { name: /^longsword/u })
    .click();
  await expect(said(page, "# attack")).toHaveCount(1);
  await expect(said(page, "# damage")).toHaveCount(1);

  await page.reload();
  await expect(page.getByRole("button", { name: "Character: Mira" })).toBeVisible();
  expect(await stored(page, "characters")).toMatchObject({ active: "mira" });
});
