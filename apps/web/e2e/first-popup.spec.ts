import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { roll } from "@rollin/engine";

import { openPanel } from "./helpers";
import { log } from "./layout";
import { openSeeded } from "./seed";

declare global {
  var registeredProperties: string[];
}

function recordRegistrations() {
  globalThis.registeredProperties = [];
  const register = CSS.registerProperty.bind(CSS);
  CSS.registerProperty = (definition) => {
    globalThis.registeredProperties.push(definition.name);
    register(definition);
  };
}

async function pageWideStyles(page: Page) {
  const styles = await page.evaluate(async () => {
    await new Promise((resolve) => {
      requestIdleCallback(resolve);
    });
    return {
      registered: globalThis.registeredProperties,
      sheets: [...document.styleSheets, ...document.adoptedStyleSheets].map((sheet) =>
        [...sheet.cssRules].map((rule) => rule.cssText),
      ),
    };
  });
  return styles;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recordRegistrations);
  const report = roll("d20", () => 1);
  await openSeeded(
    page,
    { rollLog: [{ id: 1, input: "d20", report }], globalPresets: { stab: "d6" } },
    "stab",
  );
});

test("the first hint after opening the app restyles nothing else", async ({ page }) => {
  const panel = await openPanel(page);
  const before = await pageWideStyles(page);
  await panel.getByRole("button", { name: "Edit stab" }).hover();
  await expect(page.getByRole("tooltip", { name: "Edit stab" })).toBeVisible();
  expect(await pageWideStyles(page)).toStrictEqual(before);
});

test("the first menu after opening the app restyles nothing else", async ({ page }) => {
  const before = await pageWideStyles(page);
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  expect(await pageWideStyles(page)).toStrictEqual(before);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true });

  test("the first tap on a preset restyles nothing else", async ({ page }) => {
    const before = await pageWideStyles(page);
    await page
      .getByRole("list", { name: "Preset shortcuts" })
      .getByRole("button", { name: "stab" })
      .tap();
    await expect(log(page).getByRole("treeitem")).toHaveCount(2);
    expect(await pageWideStyles(page)).toStrictEqual(before);
  });
});
