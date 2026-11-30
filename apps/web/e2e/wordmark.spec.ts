import { expect, test } from "@playwright/test";

const cursor = "header [data-wordmark-cursor]";
const wordmarkInk = "header [data-wordmark] path";

test("the wordmark's underscore blinks like the sm_ mark", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(cursor)).toHaveCSS("animation-name", "sm-blink");
  await expect(page.locator(cursor)).toHaveCSS("animation-iteration-count", "infinite");
});

test("the wordmark's underscore holds still under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(cursor)).toHaveCSS("animation-name", "none");
  await expect(page.locator(cursor)).toHaveCSS("opacity", "1");
});

test("the wordmark is drawn in the dark scheme's ink, with a lime underscore", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator(wordmarkInk)).toHaveCSS("fill", "rgb(237, 239, 234)");
  await expect(page.locator(cursor)).toHaveCSS("fill", "rgb(197, 240, 74)");
});

test("the wordmark is drawn in the light scheme's ink, with a lime underscore", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator(wordmarkInk)).toHaveCSS("fill", "rgb(18, 20, 18)");
  await expect(page.locator(cursor)).toHaveCSS("fill", "rgb(197, 240, 74)");
});
