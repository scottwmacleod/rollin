import { expect, test } from "@playwright/test";

import { expectClean } from "./axe";
import { script } from "./helpers";
import { log } from "./layout";

test("a whole session runs from the keyboard, with the palette and completion", async ({
  page,
}) => {
  await script(page, [20, 9]);
  await page.goto("/");
  const formula = page.getByRole("textbox", { name: "Formula" });
  await expect(formula).toBeFocused();

  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  const search = palette.getByRole("combobox");
  await expect(search).toBeFocused();
  await expectClean(page);
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(formula).toBeFocused();

  await page.keyboard.press("Control+k");
  await search.fill("new char");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: /^New (character|variable|preset)$/ });
  await dialog.getByLabel("Name").fill("mira");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /^mira/ })).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Control+k");
  await search.fill(">new var");
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Name").fill("str");
  await dialog.getByLabel("Value").fill("4");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  await formula.fill("d20+@s");
  const list = page.getByRole("listbox", { name: "Completions" });
  await expect(list.getByRole("option")).toHaveText(["@str"]);
  await expectClean(page);
  await page.keyboard.press("Tab");
  await expect(formula).toHaveValue("d20+@str");
  await expect(list).toBeHidden();

  await page.keyboard.press("Control+k");
  await search.fill("new preset");
  await page.keyboard.press("Enter");
  await expect(dialog.getByLabel("Formula")).toHaveValue("d20+@str");
  await dialog.getByLabel("Name").fill("attack");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();

  await formula.fill("att");
  await expect(list.getByRole("option")).toHaveText(["attack"]);
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(formula).toBeFocused();
  await formula.fill("");
  await page.keyboard.press("Control+k");
  await search.fill("attack");
  await page.keyboard.press("Enter");
  await expect(log(page)).toContainText("attack · d20+@str");
  await expect(log(page)).toContainText("total 13");
  await expect(formula).toBeFocused();

  await page.keyboard.press("Control+k");
  await search.fill("@def");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /^default/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.keyboard.press("Control+k");
  await search.fill("settings");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.keyboard.press("Control+k");
  await search.fill("export");
  const download = page.waitForEvent("download");
  await page.keyboard.press("Enter");
  expect((await download).suggestedFilename()).toMatch(/rollin.*\.json$/);

  await page.keyboard.press("Control+k");
  await search.fill("import");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.keyboard.press("Control+k");
  await search.fill("clear roll");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Yes, clear" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(log(page)).toBeHidden();
});

test("the palette is fuzzy, scoped by @ and >, and says when nothing matches", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Formula" })).toBeFocused();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const search = palette.getByRole("combobox");
  await search.fill("nwc");
  await expect(palette.getByRole("option")).toHaveText(["New character…"]);
  await search.fill("@");
  await expect(palette.getByRole("option")).toHaveText(["defaultactive"]);
  await search.fill("zzzz");
  await expect(palette).toContainText("Nothing matches.");
  await search.fill("");
  await expect(palette.getByRole("option", { name: "Clear roll log" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("Enter rolls when no completion was chosen with the arrow keys", async ({ page }) => {
  await page.goto("/");
  const formula = page.getByRole("textbox", { name: "Formula" });
  await page.getByRole("button", { name: "Save as preset" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("stab");
  await dialog.getByLabel("Formula").fill("d6");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();

  await formula.fill("sta");
  await expect(page.getByRole("option", { name: "stab" })).toBeVisible();
  await formula.press("Enter");
  await expect(page.locator("#formula-error")).toContainText(
    "isn’t a formula or one of your presets",
  );
  await formula.fill("sta");
  await formula.press("ArrowDown");
  await formula.press("Enter");
  await expect(formula).toHaveValue("stab");
});

test("the palette search takes focus even when its code arrives after the palette opens", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/PaletteResults*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Formula" })).toBeFocused();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  release?.();
  await expect(palette.getByRole("combobox")).toBeFocused();
});

test("the first palette opens ready to type in, so no letter is lost", async ({ page }) => {
  const code = page.waitForResponse(/PaletteResults/u);
  await page.goto("/");
  const response = await code;
  await page.evaluate(async (url) => {
    await import(url);
  }, response.url());
  await page.keyboard.press("Control+k");
  await page.keyboard.type("settings");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette.getByRole("combobox")).toHaveValue("settings");
});

test("rolling carries on when the palette's code can't load, and opening it again tries again", async ({
  page,
}) => {
  await page.route("**/PaletteResults*", async (route) => {
    await route.abort();
  });
  const failed = page.waitForEvent("requestfailed", (request) =>
    request.url().includes("PaletteResults"),
  );
  await page.goto("/");
  await failed;
  await expect(page.getByText("Something went wrong")).toBeHidden();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette.getByRole("alert")).toContainText("Couldn’t load the commands");
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Formula" })).toBeFocused();
  await page.unroute("**/PaletteResults*");
  await page.keyboard.press("Control+k");
  await expect(palette.getByRole("combobox")).toBeFocused();
});
