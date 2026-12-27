import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { rollOnce } from "./helpers";

const copied = async (page: Page): Promise<string> =>
  page.evaluate<string>("navigator.clipboard.readText()");

test("copying rolls gives their text without the page's styling", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await rollOnce(page, "1d20+4");
  await rollOnce(page, "2d8+6");
  await page.getByLabel("Formula").blur();
  const selected = await page.getByRole("tree").evaluate((log) => {
    document.getSelection()?.selectAllChildren(log);
    return document.getSelection()?.toString();
  });
  expect(selected).toContain("1d20+4");
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(async () => copied(page)).toBe(selected);
  const types = await page.evaluate<string[]>(
    "navigator.clipboard.read().then((items) => items.flatMap((item) => item.types))",
  );
  expect(types).toEqual(["text/plain"]);

  await page.getByLabel("Formula").fill("3d8");
  await page.getByLabel("Formula").press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
  await expect.poll(async () => copied(page)).toBe("3d8");
});
