import { expect, test } from "@playwright/test";

const cursor = "header [data-wordmark-cursor]";
const wordmarkInk = "header [data-wordmark] path";

test("the wordmark's underscore holds still", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(cursor)).toHaveCSS("animation-name", "none");
  await expect(page.locator(cursor)).toHaveCSS("opacity", "1");
});

test("the wordmark is drawn in the dark scheme's ink, with a vermilion underscore", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator(wordmarkInk)).toHaveCSS("fill", "rgb(242, 242, 242)");
  await expect(page.locator(cursor)).toHaveCSS("fill", "rgb(255, 122, 92)");
});

test("the wordmark is drawn in the light scheme's ink, with a vermilion underscore", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator(wordmarkInk)).toHaveCSS("fill", "rgb(10, 10, 10)");
  await expect(page.locator(cursor)).toHaveCSS("fill", "rgb(210, 56, 28)");
});
