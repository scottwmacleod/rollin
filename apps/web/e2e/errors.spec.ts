import { expect, test } from "@playwright/test";

import { expectClean } from "./axe";

test.describe("unexpected errors", () => {
  const SECRET = "Gorbag the Goblin King";

  test("show a friendly notice whose copied details hold no player data", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.getByLabel("Formula").fill("d20+@gorbag");
    await page.evaluate((secret) => {
      const error = new Error(`no preset called ${secret}`);
      globalThis.dispatchEvent(
        new ErrorEvent("error", {
          error,
          filename: `${location.origin}/assets/index.js`,
          message: error.message,
        }),
      );
    }, SECRET);

    const notice = page.getByRole("alert");
    await expect(notice).toContainText("Something went wrong");
    await expectClean(page, "error notice");
    await page.getByRole("button", { name: "Copy error details" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Copied." })).toBeVisible();

    const copied = await page.evaluate<string>("navigator.clipboard.readText()");
    expect(copied).toContain("rollin error details");
    const script = await page.locator('script[src^="/assets/index-"]').getAttribute("src");
    expect(copied).toContain(`Version: ${script?.replace("/assets/", "")}\n`);
    expect(copied).toContain("Browser: ");
    expect(copied).toContain("Error: Error");
    for (const forbidden of [SECRET, "gorbag", "d20+@", "Aria"]) {
      expect(copied.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }

    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(notice).toBeHidden();
    await expect(page.getByLabel("Formula")).toHaveValue("d20+@gorbag");
  });

  test("an error from somewhere else, like a browser extension, is ignored", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      for (const filename of ["chrome-extension://abc/content.js", `${location.origin}/sw.js`]) {
        globalThis.dispatchEvent(new ErrorEvent("error", { error: new Error("boom"), filename }));
      }
    });
    await expect(page.getByRole("alert")).toBeHidden();
  });

  test("a copy that the browser blocks selects the details instead", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
    });
    await page.goto("/");
    await page.evaluate(() =>
      globalThis.dispatchEvent(
        new ErrorEvent("error", {
          error: new Error("x"),
          filename: `${location.origin}/assets/index.js`,
        }),
      ),
    );
    await page.getByRole("button", { name: "Copy error details" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Couldn’t copy" })).toBeVisible();
    await expect(page.getByLabel("Error details")).toBeFocused();
  });
});
