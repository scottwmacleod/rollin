import { expect, test } from "@playwright/test";

import { expectClean } from "./axe";
import {
  appMetClosedStorage,
  closeStorage,
  expectSavedRolls,
  closePanel,
  failReading,
  newCharacter,
  openPanel,
  pressInPanel,
  presetRow,
  rollOnce,
  savePreset,
  script,
  setVariable,
  variableRow,
} from "./helpers";
import { log, rollMany, said } from "./layout";
import { openUnloaded } from "./unloaded";

test("rolling 2d6+3 with scripted dice shows the total and both dice", async ({ page }) => {
  await script(page, [6, 4], [6, 5]);
  await page.goto("/");

  await rollOnce(page, "2d6+3");

  const result = log(page);
  await expect(result).toContainText("2d6+3");
  await expect(said(page, "2d6 4 5 + 3")).toHaveCount(1);
  await expect(said(page, "total 12")).toHaveCount(1);
  await expect(page.getByRole("status")).toHaveText("Rolled 2d6+3: total 12");

  await expectClean(page);
});

test("rerolled, exploded and dropped dice are marked on the roll's line, accessibly", async ({
  page,
}) => {
  await script(
    page,
    [6, 1],
    [6, 4],
    [6, 5],
    [6, 6],
    [6, 3],
    [6, 2],
    [6, 3],
    [6, 4],
    [6, 5],
    [6, 1],
  );
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  await formula.fill("2d6r1");
  await formula.press("Enter");
  await formula.fill("2d6!");
  await formula.press("Enter");
  await formula.fill("4d6dl1");
  await formula.press("Enter");

  const entries = log(page).getByRole("treeitem");
  await expect(entries).toHaveCount(3);

  const rerolled = entries.first().locator("[data-mark=rerolled]");
  await expect(rerolled).toHaveText("1");
  await expect(rerolled).toHaveCSS("text-decoration-line", "line-through");
  await expect(entries.first()).toHaveAccessibleName(/total 9/u);
  await expect(page.getByRole("treeitem", { name: /2d6r1 1 rerolled 4 5 total 9/ })).toBeAttached();

  const exploded = entries.nth(1).locator("[data-mark]");
  await expect(exploded).toHaveCount(1);
  await expect(exploded).toHaveText("6");
  await expect(entries.nth(1)).toHaveAccessibleName(/total 11/u);
  await expect(page.getByRole("treeitem", { name: /2d6! 6 exploded 3 2 total 11/ })).toBeAttached();

  const dropped = entries.nth(2).locator(".line-through");
  await expect(dropped).toHaveCount(1);
  await expect(dropped).toHaveText("1");
  await expect(dropped).toHaveCSS("opacity", "0.6");
  await expect(entries.nth(2)).toHaveAccessibleName(/total 12/u);
  await expect(page.getByRole("treeitem", { name: /1 dropped/ }).first()).toBeAttached();

  await expect(page.getByText(/rerolled|exploded|dropped/)).toHaveCount(0);

  await expectClean(page);
});

test("an invalid formula shows the error and where it went wrong, accessibly", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Formula").fill("2d6+");
  await page.getByRole("button", { name: "Roll", exact: true }).click();

  const problem = page.locator("#formula-error");
  await expect(problem).toContainText(
    "The formula stops too soon. Add a number or dice after the last sign, like 2d6+3.",
  );
  await expect(problem.locator("[data-caret]")).toHaveText("2d6+\n    ^");
  await expect(page.getByLabel("Formula")).toHaveValue("2d6+");
  await expect(page.getByLabel("Formula")).toHaveAttribute("aria-invalid", "true");
  await expect(log(page)).toHaveCount(0);

  await expectClean(page);
});

test("an error keeps the formula box, Roll and the buttons beside it where they were", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Formula").fill("2d6+");
  const controls = [
    page.getByLabel("Formula"),
    page.getByRole("button", { name: "Roll", exact: true }),
    page.getByRole("button", { name: "Keypad" }),
    page.getByRole("button", { name: "Save as preset" }),
  ];
  const before = await Promise.all(
    controls.map(async (control) => {
      const box = await control.boundingBox();
      return box?.y;
    }),
  );
  await page.getByLabel("Formula").press("Enter");
  await expect(page.locator("#formula-error")).toContainText("stops too soon");
  const after = await Promise.all(
    controls.map(async (control) => {
      const box = await control.boundingBox();
      return box?.y;
    }),
  );
  expect(after).toEqual(before);
});

test("a huge roll shows the first 30 dice and a count of the rest, with the total in view", async ({
  page,
}) => {
  await page.goto("/");
  await rollOnce(page, "1000d1000");
  const entry = log(page).getByRole("treeitem").first();
  await expect(entry.locator("[data-term] [data-die]")).toHaveCount(30);
  await expect(entry.locator("[data-more]")).toHaveText("+970 more");
  await expect(entry.locator("[data-total]")).toBeInViewport({ ratio: 1 });
});

test("a real roll lands inside the dice's range", async ({ page }) => {
  await page.goto("/");
  await rollOnce(page, "d6");
  await expect(said(page, /total [1-6]\b/)).toHaveCount(1);
});

test("the roll log is driven by keyboard alone", async ({ page }) => {
  await script(page, [6, 4], [6, 5], [20, 17]);
  await page.goto("/");

  const formula = page.getByLabel("Formula");
  await formula.fill("2d6+3");
  await formula.press("Enter");
  await formula.fill("d20");
  await formula.press("Enter");

  await expect(log(page).getByRole("treeitem")).toHaveCount(2);
  await expect(log(page).getByRole("treeitem").nth(1)).toContainText("d20");
  await expect(log(page).getByRole("treeitem").nth(1)).toBeInViewport();

  await formula.press("Escape");
  await expect(log(page).getByRole("treeitem").nth(1)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(log(page).getByRole("treeitem").first()).toBeFocused();

  await expect(log(page).getByRole("treeitem").first()).not.toHaveAttribute("aria-expanded");
  await expect(log(page).getByRole("treeitem").first()).toHaveAccessibleName(/2d6 4 5 \+ 3/u);

  await page.keyboard.press("ArrowDown");
  await expect(log(page).getByRole("treeitem").nth(1)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(log(page).getByRole("treeitem").nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(log(page).getByRole("treeitem").first()).toBeFocused();

  await expectClean(page);

  await page.keyboard.press("Escape");
  await expect(formula).toBeFocused();
});

test("a labelled, repeated formula shows each roll with its label and repeat number", async ({
  page,
}) => {
  await script(page, [20, 15], [8, 3], [20, 4], [8, 6]);
  await page.goto("/");
  await rollOnce(page, "2x d20+5 # attack, d8+3 # damage");

  await expect(log(page).getByRole("treeitem")).toHaveCount(1);
  const entry = log(page).getByRole("treeitem").first();
  await expect(entry).toHaveAccessibleName(/repeat 1 d20\+5 # attack/u);
  await expect(entry).toHaveAccessibleName(/total 20/u);
  await expect(entry).toContainText("d8+3 # damage");
  await expect(entry).toHaveAccessibleName(/total 6/u);
  await expect(entry).toHaveAccessibleName(/repeat 2 d20\+5 # attack/u);
  await expect(entry).toHaveAccessibleName(/total 9/u);

  await expectClean(page);
});

test("Shift+Enter starts a new line, and Enter rolls each line as its own roll", async ({
  page,
}) => {
  await script(page, [20, 15], [6, 2], [6, 5]);
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  await formula.pressSequentially("d20+5 # attack");
  await formula.press("Shift+Enter");
  await formula.pressSequentially("2d6");
  await expect(formula).toHaveValue("d20+5 # attack\n2d6");
  const twoLines = await formula.evaluate((box) => box.getBoundingClientRect().height);
  await formula.press("Shift+Enter");
  await formula.pressSequentially("3");
  const threeLines = await formula.evaluate((box) => box.getBoundingClientRect().height);
  expect(threeLines).toBeGreaterThan(twoLines);
  await formula.press("Enter");

  const entry = log(page).getByRole("treeitem").first();
  await expect(entry).toContainText("d20+5 # attack");
  await expect(entry).toHaveAccessibleName(/total 20/u);
  await expect(entry).toContainText("2d6 2 5");
  await expect(entry).toHaveAccessibleName(/total 7/u);
  await expect(entry).toHaveAccessibleName(/total 3/u);
  await expect(formula).toHaveValue("d20+5 # attack\n2d6\n3");
});

test.describe("rolling before saved data has loaded", () => {
  test("an error stays on screen once it loads", async ({ page }) => {
    const finishLoading = await openUnloaded(page);
    await rollOnce(page, "101x d6");
    await expect(page.locator("#formula-error")).toContainText("Repeat cap (100) exceeded");
    await finishLoading();
    await expect(page.locator("#formula-error")).toContainText("Repeat cap (100) exceeded");
  });

  test("a roll that needs a character's variable goes through once it loads", async ({ page }) => {
    const finishLoading = await openUnloaded(page);
    await rollOnce(page, "d20+@str");
    await expect(page.locator("#formula-error")).toBeVisible();
    await finishLoading();
    await expect(log(page)).toContainText("d20+@str");
    await expect(page.locator("#formula-error")).toBeHidden();
  });

  test("an earlier roll picked then stays the big one once the saved rolls arrive", async ({
    context,
    page,
  }) => {
    await page.goto("/");
    await rollMany(page, 4);
    await expectSavedRolls(page, 4);
    const late = await context.newPage();
    const finishLoading = await openUnloaded(late);
    await rollOnce(late, "5+1");
    await rollOnce(late, "5+2");
    await log(late).getByRole("treeitem").first().click();
    const total = late.getByRole("region", { name: "Earlier roll" }).locator("[data-total]");
    await expect(total).toHaveText("6");
    await finishLoading();
    await expect(log(late).getByRole("treeitem")).toHaveCount(6);
    await expect(total).toHaveText("6");
  });
});

test("a success count marks each die and reports successes minus failures", async ({ page }) => {
  await script(page, [10, 9], [10, 5], [10, 1]);
  await page.goto("/");
  await rollOnce(page, "3d10>=8f1");

  await expect(said(page, /9\s+success/u)).toHaveCount(1);
  await expect(said(page, /1\s+failure/u)).toHaveCount(1);
  await expect(said(page, "total 0")).toHaveCount(1);

  await expectClean(page);
});

async function openClear(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
}

test("the roll log survives a reload, and Clear empties it for good", async ({ page }) => {
  await page.goto("/");
  await rollOnce(page, "d6+1");
  await expect(log(page)).toContainText("d6+1");
  await expectSavedRolls(page, 1);

  await page.reload();
  await expect(log(page)).toContainText("d6+1");

  await expect(page.getByRole("button", { name: "Clear", exact: true })).toHaveCount(0);
  await openClear(page);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(log(page)).toBeVisible();

  await openClear(page);
  await expect(page.getByRole("button", { name: "Yes, clear" })).toBeFocused();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();

  await expectSavedRolls(page, null);

  await page.reload();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
});

test("a roll made as the page reloads is kept, and saving waits until a roll is on screen", async ({
  page,
}) => {
  await page.goto("/");
  await rollOnce(page, "d6+1");
  await expectSavedRolls(page, 1);
  await page.getByLabel("Formula").fill("d8+2");
  const savedAsItShows = await page.evaluate(async () => {
    const open = indexedDB.open("rollin");
    await new Promise((resolve) => {
      open.addEventListener("success", resolve);
    });
    document.querySelector("form")?.requestSubmit();
    await new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });
    const read = open.result.transaction("kv").objectStore("kv").get("rollLog");
    await new Promise((resolve) => {
      read.addEventListener("success", resolve);
    });
    open.result.close();
    const saved: unknown = read.result;
    return saved;
  });
  expect(savedAsItShows).toHaveLength(1);
  await expectSavedRolls(page, 2);

  await page.getByLabel("Formula").fill("d10+3");
  await Promise.all([
    page.waitForEvent("load"),
    page.evaluate(() => {
      document.querySelector("form")?.requestSubmit();
      location.reload();
    }),
  ]);
  await expect(log(page)).toContainText("d8+2");
  await expect(log(page)).toContainText("d10+3");
});

test("only a roll made now fades in, a tapped roll still fades under reduced motion, and a keyboard roll never fades", async ({
  page,
}) => {
  await page.goto("/");
  await rollOnce(page, "d6+1");
  await expectSavedRolls(page, 1);
  await page.reload();
  await expect(log(page)).toContainText("d6+1");
  await expect(page.locator(".roll-arrive")).toHaveCount(0);

  const fresh = page.locator(".roll-arrive");
  const animationOf = async () => {
    const name = await fresh.evaluate((el) => getComputedStyle(el).animationName);
    return name;
  };
  const tapRoll = async (formula: string) => {
    await page.getByLabel("Formula").fill(formula);
    await page.getByRole("button", { name: "Roll", exact: true }).click();
  };

  await tapRoll("d8");
  await tapRoll("d4");
  await expect(fresh).toHaveCount(1);
  await expect(fresh).toContainText("d4");
  expect(await animationOf()).toBe("roll-arrive");

  await rollOnce(page, "d12");
  await expect(fresh).toContainText("d12");
  expect(await animationOf()).toBe("none");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await tapRoll("d10");
  await expect(fresh).toContainText("d10");
  expect(await animationOf()).toBe("roll-arrive");

  await log(page).getByRole("treeitem").first().click();
  await page.getByRole("button", { name: "Back to latest" }).click();
  await expect(log(page).getByRole("treeitem").last()).toContainText("d10");
  await expect(fresh).toHaveCount(0);
});

test("a roll in one tab appears in another, and Clear follows", async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto("/");
  await b.goto("/");
  await expect(b.getByText("Rolls will appear here.")).toBeVisible();

  await rollOnce(a, "2d4");
  await expect(log(b)).toContainText("2d4");

  await rollOnce(b, "d8");
  await expect(log(a)).toContainText("d8");
  await expect(log(a)).toContainText("2d4");

  await openClear(a);
  await a.getByRole("button", { name: "Yes, clear" }).click();
  await expect(b.getByText("Rolls will appear here.")).toBeVisible();
});

test("a roll in another tab redraws only its own row, and Clear and Undo follow", async ({
  context,
}) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto("/");
  await b.goto("/");
  await expect(b.getByText("Rolls will appear here.")).toBeVisible();
  const rows = log(b).getByRole("treeitem");
  await rollOnce(a, "d2");
  await rollOnce(a, "d4");
  await rollOnce(a, "d6");
  await rollOnce(a, "d8");
  await rollOnce(a, "d10");
  await rollOnce(a, "d12");
  await expect(rows).toHaveCount(6);

  await b.evaluate(() => Reflect.set(globalThis, "__rollinLogRenders", 0));
  await rollOnce(a, "d20");
  await expect(rows).toHaveCount(7);
  await expect(rows.last()).toContainText("d20");
  const renders = await b.evaluate(() => Number(Reflect.get(globalThis, "__rollinLogRenders")));
  expect(renders).toBeGreaterThan(0);
  expect(renders).toBeLessThan(5);

  await openClear(a);
  await a.getByRole("button", { name: "Yes, clear" }).click();
  await expect(rows).toHaveCount(0);
  await a.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(7);
  await expect(rows.first()).toContainText("d2");
});

test("rolls are still saved after the browser closes the storage", async ({ page }) => {
  await page.goto("/");
  await rollOnce(page, "1d20");
  await expectSavedRolls(page, 1);
  await closeStorage(page, { cleared: false });
  await rollOnce(page, "1d6");
  await appMetClosedStorage(page);
  await expectSavedRolls(page, 2);
  await expect(page.getByText(/won’t be kept/u)).toBeHidden();
});

test("clearing the site's data while the app is open doesn't empty the characters on screen", async ({
  page,
}) => {
  await page.goto("/");
  await newCharacter(page, "Aria");
  await closeStorage(page, { cleared: true });
  await setVariable(page, "str", "3");
  await expect(page.getByText(/won’t be kept/u)).toBeVisible();
  await expect(page.getByText("Aria").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("str").filter({ visible: true }).first()).toBeVisible();
});

test("with storage blocked the app still rolls and says the log won't be kept", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { value: undefined });
  });
  await page.goto("/");
  await expect(page.getByText(/won’t be kept/)).toBeVisible();
  await rollOnce(page, "d20");
  await expect(log(page)).toContainText("d20");
});

test("a saved log that can't be read is never replaced, and comes back with the next roll", async ({
  page,
}) => {
  await page.goto("/");
  await rollOnce(page, "d4");
  await rollOnce(page, "d6");
  await expectSavedRolls(page, 2);
  await failReading(page, "rollLog", 2);
  await page.reload();
  await expect(page.getByText(/won’t be kept/u)).toBeVisible();
  await rollOnce(page, "d20");
  await expect(log(page).getByRole("treeitem")).toHaveCount(3);
  await expect(page.getByText(/won’t be kept/u)).toHaveCount(0);
  await expectSavedRolls(page, 3);
});

test("storage that doesn't answer is mentioned after 3 seconds, until it does", async ({
  page,
}) => {
  await page.clock.install();
  const finishLoading = await openUnloaded(page);
  await rollOnce(page, "d20");
  await page.clock.runFor(3000);
  await expect(page.getByText(/won’t be kept/u)).toBeVisible();
  await finishLoading();
  await expect(page.getByText(/won’t be kept/u)).toHaveCount(0);
  await expect(log(page).getByRole("treeitem")).toHaveCount(1);
  await expectSavedRolls(page, 1);
});

test("the examples show once storage has taken 3 seconds to answer", async ({ page }) => {
  await page.clock.install();
  await openUnloaded(page);
  const example = page.getByRole("button", { name: "Roll 4d6kh3" });
  await expect(page.getByLabel("Formula")).toBeVisible();
  await expect(example).toBeHidden();
  await page.clock.runFor(3000);
  await expect(example).toBeVisible();
});

test.describe("settings", () => {
  const bgOf = (page: import("@playwright/test").Page) =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  test("opens from the button and by keyboard", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Settings/ }).click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByLabel("Formula").focus();
    await page.keyboard.press("ControlOrMeta+,");
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  });

  test("light and dark follow the OS", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    const dark = await bgOf(page);

    await page.emulateMedia({ colorScheme: "light" });
    expect(await bgOf(page)).not.toBe(dark);
  });
});

test.describe("global presets", () => {
  test("save, roll, edit, delete and reload", async ({ page }) => {
    await script(page, [20, 7], [20, 12]);
    await page.goto("/");
    const row = presetRow(page);
    await expect(row).toHaveText("New preset");

    await page.getByLabel("Formula").fill("d20+5");
    await page.getByRole("button", { name: "Save as preset" }).click();
    const dialog = page.getByRole("dialog", { name: /preset$|^Edit/u });
    await expect(dialog.getByLabel("Formula")).toHaveValue("d20+5");
    await dialog.getByLabel("Name").fill("Attack");
    await expectClean(page);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(row.getByRole("button", { name: "attack d20+5" })).toBeVisible();

    await row.getByRole("button", { name: "attack d20+5" }).click();
    await expect(log(page)).toContainText("attack d20+5");
    await expect(said(page, "total 12")).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText("Rolled attack (d20+5): total 12");

    await rollOnce(page, "ATTACK");
    await expect(said(page, "total 17")).toHaveCount(1);
    await expectSavedRolls(page, 2);

    await page.reload();
    await expect(row.getByRole("button", { name: "attack d20+5" })).toBeVisible();

    await pressInPanel(page, "Edit attack");
    await dialog.getByLabel("Name").fill("strike");
    await dialog.getByLabel("Formula").fill("d20+7");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(row.getByRole("button", { name: "strike d20+7" })).toBeVisible();
    await expect(row.getByRole("button", { name: "attack d20+5" })).toHaveCount(0);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /^Character:/u })).toBeFocused();

    await pressInPanel(page, "Edit strike");
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog.getByRole("button", { name: "Keep it" }).click();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog.getByRole("button", { name: "Yes, delete" }).click();
    await expect(dialog).toBeHidden();
    await expect(row).toHaveText("New preset");
    await expect(page.getByRole("button", { name: /^Character:/u })).toBeFocused();
    await page.reload();
    await expect(row).toHaveText("New preset");
  });

  test("a reserved name, a bad formula and a name already taken are caught before saving", async ({
    page,
  }) => {
    await page.goto("/");
    await savePreset(page, { name: "atk", formula: "d20+5" });

    await page.getByRole("button", { name: "New preset" }).click();
    const dialog = page.getByRole("dialog");
    const save = dialog.getByRole("button", { name: "Save", exact: true });

    await dialog.getByLabel("Name").fill("roll");
    await expect(dialog).toContainText("it is reserved");
    await expect(save).toBeDisabled();

    await dialog.getByLabel("Name").fill("bad");
    await dialog.getByLabel("Formula").fill("d20+");
    await expect(dialog).toContainText("The formula stops too soon.");
    await expect(save).toBeDisabled();
    await expectClean(page);

    await dialog.getByLabel("Name").fill("ATK");
    await dialog.getByLabel("Formula").fill("d20+9");
    await expect(dialog).toContainText("already exists");
    await dialog.getByRole("button", { name: "Replace" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "atk d20+9" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^atk d20/ })).toHaveCount(1);
  });

  test("Escape closes the dialog without saving", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "New preset" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("nope");
    await dialog.getByLabel("Formula").fill("d4");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "New preset" })).toBeFocused();
    await expect(presetRow(page)).toHaveText("New preset");
  });

  test("an unknown name suggests a saved one", async ({ page }) => {
    await page.goto("/");
    await savePreset(page, { name: "fireball", formula: "8d6" });
    await rollOnce(page, "firebal");
    const problem = page.locator("#formula-error");
    await expect(problem).toContainText("“firebal” isn’t a formula or one of your presets.");
    await expect(problem).toContainText("Did you mean the preset “fireball”?");
  });

  test("a preset saved in one tab appears in another, and a delete follows", async ({
    context,
  }) => {
    const a = await context.newPage();
    const b = await context.newPage();
    await a.goto("/");
    await b.goto("/");
    await savePreset(a, { name: "smite", formula: "2d8+3" });
    await expect(b.getByRole("button", { name: "smite 2d8+3" })).toBeVisible();

    await pressInPanel(b, "Edit smite");
    await b
      .getByRole("dialog", { name: "Edit smite" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await b.getByRole("button", { name: "Yes, delete" }).click();
    await expect(a.getByRole("button", { name: "smite 2d8+3" })).toHaveCount(0);
  });
});

test.describe("characters and variables", () => {
  test("create a character, set @str, roll d20+@str and switch", async ({ page }) => {
    await script(page, [20, 10], [20, 10]);
    await page.goto("/");
    const active = page.getByRole("button", { name: /^Character:/u });
    await expect(active).toHaveAccessibleName("Character: default");

    await pressInPanel(page, "New character");
    const dialog = page.getByRole("dialog", { name: "New character" });
    await dialog.getByLabel("Name").fill("!!!");
    await expect(dialog).toContainText("Use at least one letter or number.");
    await expect(dialog.getByRole("button", { name: "Create" })).toBeDisabled();
    await dialog.getByLabel("Name").fill("Aria Moonwhisper");
    await expectClean(page);
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();
    await expect(active).toHaveAccessibleName("Character: Aria Moonwhisper");

    await setVariable(page, "@STR", "3");
    await expect(variableRow(page)).toContainText("@str 3");

    await rollOnce(page, "d20+@str");
    await expect(said(page, "total 13")).toHaveCount(1);

    const panel = await openPanel(page);
    const variables = panel.getByRole("complementary", { name: /^Variables/u });
    await expect(panel.getByRole("button", { name: /^aria/iu })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await panel.getByRole("button", { name: /^default/u }).click();
    await expect(variables).toContainText("No variables yet");
    await closePanel(page);
    await expect(variableRow(page)).toHaveCount(0);
    await rollOnce(page, "d20+@str");
    await expect(page.locator("#formula-error")).toContainText(
      "default has no variable called @str yet.",
    );

    await openPanel(page);
    await panel.getByRole("button", { name: /^aria/iu }).click();
    await expect(variables).toContainText("@str");
    await expectClean(page);
  });

  test("an unknown variable gets the defined names and a suggestion", async ({ page }) => {
    await page.goto("/");
    await setVariable(page, "str", "3");
    await rollOnce(page, "d20+@stre");
    const problem = page.locator("#formula-error");
    await expect(problem).toContainText("default has no variable called @stre yet.");
    await expect(problem).toContainText("Its variables: @str.");
    await expect(problem).toContainText("Did you mean @str?");
    await expect(problem.locator("[data-caret]")).toHaveText("d20+@stre\n    ^^^^^");
  });

  test("a character's preset shadows a global one, and everything survives a reload", async ({
    page,
  }) => {
    await page.goto("/");
    const presets = presetRow(page);

    await savePreset(page, { name: "attack", formula: "d20+1", scope: "Every character" });
    await expect(presets.getByRole("button", { name: "attack d20+1" })).toBeVisible();

    await newCharacter(page, "aria");
    await savePreset(page, { name: "attack", formula: "d20+7", scope: "Only aria" });
    await expect(presets.getByRole("button", { name: /^attack/ })).toHaveCount(1);
    await expect(presets.getByRole("button", { name: "attack d20+7" })).toBeVisible();

    await page.reload();
    await expect(presets.getByRole("button", { name: "attack d20+7" })).toBeVisible();

    const panel = await openPanel(page);
    await panel.getByRole("button", { name: /^default/u }).click();
    await expect(panel.getByRole("button", { name: "attack d20+1 global" })).toBeVisible();
    await closePanel(page);
    await expect(presets.getByRole("button", { name: "attack d20+1" })).toBeVisible();
  });

  test("characters and variables sync to a second tab", async ({ context }) => {
    const a = await context.newPage();
    const b = await context.newPage();
    await a.goto("/");
    await b.goto("/");
    await newCharacter(a, "aria");
    await setVariable(a, "str", "3");
    await expect(b.getByRole("button", { name: "Character: aria" })).toBeVisible();
    await expect(variableRow(b)).toContainText("@str");

    await pressInPanel(b, "Edit aria");
    const dialog = b.getByRole("dialog", { name: /^Edit/u });
    await dialog.getByLabel("Name").fill("bo");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(a.getByRole("button", { name: "Character: bo" })).toBeVisible();
    await pressInPanel(b, "Edit bo");
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await b.getByRole("button", { name: "Yes, delete" }).click();
    const panel = await openPanel(a);
    await expect(panel.getByRole("complementary", { name: "Characters" })).not.toContainText("bo");
    await expect(panel.getByRole("button", { name: /^default/u })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

test("Up and Down step through past rolls and back to the draft, moving between lines first", async ({
  page,
}) => {
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  await formula.fill("d20");
  await formula.press("Enter");

  await formula.fill("2d6+3");
  await formula.press("Enter");

  await formula.fill("d4");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("2d6+3");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("d20");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("d20");
  await formula.press("ArrowDown");
  await formula.press("ArrowDown");
  await expect(formula).toHaveValue("d4");

  await formula.fill("");
  await formula.pressSequentially("d6");
  await formula.press("Shift+Enter");
  await formula.pressSequentially("d8");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("d6\nd8");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("2d6+3");
  await formula.press("ArrowDown");
  await expect(formula).toHaveValue("d6\nd8");
});

test("the empty log offers example rolls that roll when tapped", async ({ page }) => {
  await script(page, [6, 3], [6, 4], [6, 5], [6, 6]);
  await page.goto("/");
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  await expect(page.getByText(/kh3 keeps the highest three/u)).toBeVisible();

  await page.getByRole("button", { name: "Roll 4d6kh3" }).click();
  await expect(log(page)).toContainText("4d6kh3");
  await expect(said(page, "total 15")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Roll 4d6kh3" })).toHaveCount(0);
});

test("a new roll re-renders only the rows that change, not the whole log", async ({ page }) => {
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  const rows = log(page).getByRole("treeitem");
  async function roll(count: number) {
    await formula.fill("1d20");
    await formula.press("Enter");
    await expect(rows).toHaveCount(count);
  }
  await roll(1);
  await roll(2);
  await roll(3);
  await roll(4);
  await roll(5);
  await roll(6);

  await page.evaluate(() => Reflect.set(globalThis, "__rollinLogRenders", 0));
  await roll(7);

  const renders = await page.evaluate(() => Number(Reflect.get(globalThis, "__rollinLogRenders")));
  expect(renders).toBeGreaterThan(0);
  expect(renders).toBeLessThan(5);
});

test("an earlier roll can be made big again, with a way back, by mouse or keyboard alone", async ({
  page,
}) => {
  await script(page, [20, 7], [6, 4], [8, 3], [4, 2]);
  await page.goto("/");
  await rollOnce(page, "d20+1");
  await rollOnce(page, "d6+2");
  await rollOnce(page, "d8+3");
  const rows = log(page).getByRole("treeitem");
  const earlier = page.getByRole("region", { name: "Earlier roll" });
  const back = page.getByRole("button", { name: "Back to latest" });
  await expect(back).toHaveCount(0);

  await said(page, "d20+1").click();
  await expect(earlier).toContainText("d20+1");
  await expect(earlier.locator("[data-total]")).toHaveText("8");
  await expect(rows).toHaveCount(3);
  await expect(said(page, "d20+1")).toHaveAttribute("aria-selected", "true");
  await expectClean(page);
  await back.click();
  await expect(earlier).toHaveCount(0);
  await expect(rows.last()).toBeFocused();
  await expect(rows.last()).toHaveAccessibleName(/d8\+3/u);

  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(earlier).toContainText("d6+2");
  await expect(said(page, "d6+2")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(back).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows.last()).toBeFocused();

  await rows.last().click();
  await expect(back).toHaveCount(0);
  await said(page, "d20+1").click();
  await rollOnce(page, "d4");
  await expect(earlier).toHaveCount(0);
  await expect(rows).toHaveCount(4);
  await expect(rows.last()).toHaveAccessibleName(/total 2/u);
});

test("a preset that fails takes the big spot, even while an earlier roll is picked", async ({
  page,
}) => {
  await page.goto("/");
  await savePreset(page, { name: "stab", formula: "d20+@nope" });
  await rollMany(page, 14);
  const rows = log(page).getByRole("treeitem");
  const stab = page.getByRole("button", { name: /^stab/u });
  const earlier = page.getByRole("region", { name: "Earlier roll" });

  await rows.first().click();
  await expect(earlier).toBeVisible();
  await stab.click();
  await expect(earlier).toHaveCount(0);
  await expect(rows.last().getByText("no variable called @nope")).toBeInViewport({ ratio: 1 });

  await rollOnce(page, "d6");
  await rows.last().click();
  await stab.click();
  await expect(earlier).toHaveCount(0);
  await expect(rows.last().getByText("no variable called @nope")).toBeInViewport({ ratio: 1 });
});

test("a preset that fails replaces the error of a formula that failed before it", async ({
  page,
}) => {
  await page.goto("/");
  await savePreset(page, { name: "stab", formula: "d20+@nope" });
  await rollOnce(page, "d20+@other");
  const older = page.locator("#formula-error");
  await expect(older).toContainText("@other");
  await page.getByRole("button", { name: /^stab/u }).click();
  await expect(log(page)).toContainText("no variable called @nope");
  await expect(older).toHaveCount(0);
});
