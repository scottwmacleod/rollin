import { expect, test } from "@playwright/test";

import { stored } from "./helpers";
import { log } from "./layout";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.assign(globalThis, { rollinTestSample: true }));
});

test("a first visit opens on Mira, whose presets roll straight away and stay after a reload", async ({
  page,
}) => {
  await page.goto("/");
  const characters = page.getByRole("complementary", { name: "Characters" });
  await expect(characters.getByRole("button", { name: /^Mira/u })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(characters.getByRole("button", { name: /^default/u })).toBeVisible();
  await expect(page.getByText("@str", { exact: true })).toBeVisible();

  await page
    .getByRole("complementary", { name: "Presets" })
    .getByRole("button", { name: /^longsword/u })
    .click();
  await expect(log(page)).toContainText("# attack");
  await expect(log(page)).toContainText("# damage");

  await page.reload();
  await expect(characters.getByRole("button", { name: /^Mira/u })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await stored(page, "characters")).toMatchObject({ active: "mira" });
});
