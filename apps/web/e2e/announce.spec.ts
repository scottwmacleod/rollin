import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { rollOnce } from "./helpers";

async function listen(page: Page): Promise<() => Promise<string[]>> {
  await page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(globalThis, { heard });
    const region = [...document.querySelectorAll('main [role="status"]')].find((el) =>
      el.textContent.startsWith("Rolled"),
    );
    if (region === undefined) throw new Error("Nothing announces rolls");
    new MutationObserver((changes) => {
      const added = changes.flatMap(({ addedNodes }) => [...addedNodes]);
      const edited = changes.filter(({ type }) => type === "characterData");
      heard.push(
        ...added.map((node) => node.textContent ?? ""),
        ...edited.map(({ target }) => target.textContent ?? ""),
      );
    }).observe(region, { childList: true, characterData: true, subtree: true });
  });
  return async () =>
    page.evaluate(() => {
      const heard: unknown = Reflect.get(globalThis, "heard");
      return Array.isArray(heard) ? heard.map(String) : [];
    });
}

test("every roll is announced once, even when it reads the same as the last", async ({ page }) => {
  await page.goto("/");
  await rollOnce(page, "3");
  const heard = await listen(page);
  await rollOnce(page, "3");
  await rollOnce(page, "3");
  const same = "Rolled 3: total 3";
  await expect.poll(heard).toStrictEqual([same, same]);

  await page.keyboard.press("Control+,");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByLabel("Formula").fill("2d");
  expect(await heard()).toHaveLength(2);

  await rollOnce(page, "nope");
  await rollOnce(page, "nope");
  const failed = expect.stringContaining("Can’t roll nope");
  await expect.poll(heard).toStrictEqual([same, same, failed, failed]);
});
