import { expect, test } from "@playwright/test";

import { axe } from "./axe";

for (const scheme of ["light", "dark"] as const) {
  test(`rolling 2d6+3 with scripted dice shows the total and both dice in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() =>
      Object.assign(window, {
        __rollinDice: [
          { sides: 6, face: 4 },
          { sides: 6, face: 5 },
        ],
      }),
    );
    await page.goto("/");

    await page.getByLabel("Formula").fill("2d6+3");
    await page.getByLabel("Formula").press("Enter");

    const result = page.getByRole("tree", { name: "Roll log" });
    await expect(result).toContainText("2d6+3");
    await expect(result).toContainText("2d6 4 5 + 3");
    await expect(result).toContainText("total 12");
    await expect(page.getByRole("status")).toHaveText("Rolled 2d6+3: total 12");

    const results = await (await axe(page)).analyze();
    expect(results.violations).toEqual([]);
  });
}

test("a dropped die is marked on the roll's line, accessibly", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(window, {
      __rollinDice: [3, 4, 5, 1].map((face) => ({ sides: 6, face })),
    }),
  );
  await page.goto("/");
  await page.getByLabel("Formula").fill("4d6dl1");
  await page.getByLabel("Formula").press("Enter");

  const result = page.getByRole("tree", { name: "Roll log" });
  await expect(result).toContainText("total 12");
  const dropped = result.locator(".line-through");
  await expect(dropped).toHaveCount(1);
  await expect(dropped).toHaveText("1");
  await expect(dropped).toHaveCSS("opacity", "0.6");
  await expect(page.getByText("dropped", { exact: false })).toHaveCount(0);
  await expect(result.getByRole("treeitem", { name: /1 dropped/ }).first()).toBeAttached();

  const results = await (await axe(page)).analyze();
  expect(results.violations).toEqual([]);
});

test("rerolled and exploded dice are marked on the roll's line, accessibly", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(window, {
      __rollinDice: [1, 4, 5, 6, 3, 2].map((face) => ({ sides: 6, face })),
    }),
  );
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  await formula.fill("2d6r1");
  await formula.press("Enter");
  await formula.fill("2d6!");
  await formula.press("Enter");

  const entries = page.getByRole("tree", { name: "Roll log" }).getByRole("treeitem");
  await expect(entries).toHaveCount(2);

  const rerolled = entries.first().locator("[data-mark=rerolled]");
  await expect(rerolled).toHaveText("1");
  await expect(rerolled).toHaveCSS("text-decoration-line", "line-through");
  await expect(entries.first()).toContainText("total 9");
  await expect(page.getByRole("treeitem", { name: /2d6r1 1 rerolled 4 5 total 9/ })).toBeAttached();

  const exploded = entries.nth(1).locator("[data-mark]");
  await expect(exploded).toHaveCount(1);
  await expect(exploded).toHaveText("6");
  await expect(entries.nth(1)).toContainText("total 11");
  await expect(page.getByRole("treeitem", { name: /2d6! 6 exploded 3 2 total 11/ })).toBeAttached();

  await expect(page.getByText(/rerolled|exploded/)).toHaveCount(0);

  const results = await (await axe(page)).analyze();
  expect(results.violations).toEqual([]);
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
  await expect(page.getByRole("tree", { name: "Roll log" })).toHaveCount(0);

  const results = await (await axe(page)).analyze();
  expect(results.violations).toEqual([]);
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
  await page.getByLabel("Formula").fill("1000d1000");
  await page.getByLabel("Formula").press("Enter");
  const entry = page.getByRole("tree", { name: "Roll log" }).getByRole("treeitem").first();
  await expect(entry.locator("[data-term] [data-die]")).toHaveCount(30);
  await expect(entry.locator("[data-more]")).toHaveText("+970 more");
  await expect(entry.getByText("total", { exact: true })).toBeInViewport();
});

test("a formula over a hard limit is refused with the cap named", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Formula").fill("1001d6");
  await page.getByLabel("Formula").press("Enter");
  await expect(page.locator("#formula-error")).toContainText(
    "Dice per term cap (1000) exceeded by '1001d6'.",
  );
});

test("a real roll lands inside the dice's range", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Formula").fill("d6");
  await page.getByLabel("Formula").press("Enter");
  await expect(page.getByRole("tree", { name: "Roll log" })).toContainText(/total [1-6]\b/);
});

for (const scheme of ["light", "dark"] as const) {
  test(`the roll log is driven by keyboard alone, in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() =>
      Object.assign(window, {
        __rollinDice: [
          { sides: 6, face: 4 },
          { sides: 6, face: 5 },
          { sides: 20, face: 17 },
        ],
      }),
    );
    await page.goto("/");

    const formula = page.getByLabel("Formula");
    await formula.fill("2d6+3");
    await formula.press("Enter");
    await formula.fill("d20");
    await formula.press("Enter");

    const log = page.getByRole("tree", { name: "Roll log" });
    await expect(log.getByRole("treeitem")).toHaveCount(2);
    await expect(log.getByRole("treeitem").nth(1)).toContainText("d20");
    await expect(log.getByRole("treeitem").nth(1)).toBeInViewport();

    await formula.press("Escape");
    await expect(log.getByRole("treeitem").first()).toBeFocused();

    await expect(log.getByRole("treeitem").first()).not.toHaveAttribute("aria-expanded");
    await expect(log.getByRole("treeitem").first()).toContainText("2d6 4 5 + 3");

    await page.keyboard.press("ArrowDown");
    await expect(log.getByRole("treeitem").nth(1)).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(log.getByRole("treeitem").nth(1)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(log.getByRole("treeitem").first()).toBeFocused();

    const results = await (await axe(page)).analyze();
    expect(results.violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(formula).toBeFocused();
  });
}

test("a labelled, repeated formula shows each roll with its label and repeat number", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.assign(window, {
      __rollinDice: [
        { sides: 20, face: 15 },
        { sides: 8, face: 3 },
        { sides: 20, face: 4 },
        { sides: 8, face: 6 },
      ],
    }),
  );
  await page.goto("/");
  await page.getByLabel("Formula").fill("2x d20+5 # attack, d8+3 # damage");
  await page.getByLabel("Formula").press("Enter");

  const log = page.getByRole("tree", { name: "Roll log" });
  await expect(log.getByRole("treeitem")).toHaveCount(1);
  const entry = log.getByRole("treeitem").first();
  await expect(entry).toContainText("repeat 1 d20+5 # attack");
  await expect(entry).toContainText("total 20");
  await expect(entry).toContainText("d8+3 # damage");
  await expect(entry).toContainText("total 6");
  await expect(entry).toContainText("repeat 2 d20+5 # attack");
  await expect(entry).toContainText("total 9");

  const results = await (await axe(page)).analyze();
  expect(results.violations).toEqual([]);
});

test("Shift+Enter starts a new line, and Enter rolls each line as its own roll", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.assign(globalThis, {
      __rollinDice: [
        { sides: 20, face: 15 },
        { sides: 6, face: 2 },
        { sides: 6, face: 5 },
      ],
    }),
  );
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

  const log = page.getByRole("tree", { name: "Roll log" });
  const entry = log.getByRole("treeitem").first();
  await expect(entry).toContainText("d20+5 # attack");
  await expect(entry).toContainText("total 20");
  await expect(entry).toContainText("2d6 2 5");
  await expect(entry).toContainText("total 7");
  await expect(entry).toContainText("total 3");
  await expect(formula).toHaveValue("d20+5 # attack\n2d6\n3");
});

test("pasted lines keep their breaks and roll one per line", async ({ page }) => {
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  await formula.fill("d20\n\n2d6\n");
  await formula.press("Enter");

  const entry = page.getByRole("tree", { name: "Roll log" }).getByRole("treeitem").first();
  await expect(entry).toContainText("d20, 2d6");
  await expect(page.locator("#formula-error")).toHaveCount(0);
});

test("a repeat over the limit is refused with a hint when it has no dice", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Formula").fill("101x d6");
  await page.getByLabel("Formula").press("Enter");
  await expect(page.locator("#formula-error")).toContainText(
    "Repeat cap (100) exceeded by '101x'.",
  );
  await page.getByLabel("Formula").fill("2x3");
  await page.getByLabel("Formula").press("Enter");
  await expect(page.locator("#formula-error")).toContainText(
    "Use * to multiply. Did you mean 2*3?",
  );
});

test("a success count marks each die and reports successes minus failures", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(window, {
      __rollinDice: [
        { sides: 10, face: 9 },
        { sides: 10, face: 5 },
        { sides: 10, face: 1 },
      ],
    }),
  );
  await page.goto("/");
  await page.getByLabel("Formula").fill("3d10>=8f1");
  await page.getByLabel("Formula").press("Enter");

  const result = page.getByRole("tree", { name: "Roll log" });
  await expect(result).toContainText(/9\s+success/u);
  await expect(result).toContainText(/1\s+failure/u);
  await expect(result).toContainText("total 0");

  const results = await (await axe(page)).analyze();
  expect(results.violations).toEqual([]);
});

test("a success count in arithmetic is refused with the reason", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Formula").fill("6d10>=8+2");
  await page.getByLabel("Formula").press("Enter");
  await expect(page.locator("#formula-error")).toContainText(
    "A success count cannot be used in arithmetic",
  );
});

test("a percentile roll shows the term as typed with its d100 faces", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(window, {
      __rollinDice: [
        { sides: 100, face: 37 },
        { sides: 100, face: 92 },
      ],
    }),
  );
  await page.goto("/");
  await page.getByLabel("Formula").fill("2D%");
  await page.getByLabel("Formula").press("Enter");

  const result = page.getByRole("tree", { name: "Roll log" });
  await expect(result).toContainText("2D%");
  await expect(result).toContainText("37 92");
  await expect(result).toContainText("total 129");

  const results = await (await axe(page)).analyze();
  expect(results.violations).toEqual([]);
});

async function openClear(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
}

function savedLog(page: import("@playwright/test").Page): Promise<unknown[] | undefined> {
  return page.evaluate(
    () =>
      new Promise<unknown[] | undefined>((resolve) => {
        const open = indexedDB.open("rollin");
        open.onsuccess = () => {
          const get = open.result.transaction("kv").objectStore("kv").get("rollLog");
          get.onsuccess = () => {
            open.result.close();
            resolve(get.result as unknown[] | undefined);
          };
        };
      }),
  );
}

async function rollOnce(page: import("@playwright/test").Page, formula: string) {
  await page.getByLabel("Formula").fill(formula);
  await page.getByLabel("Formula").press("Enter");
}

test("the roll log survives a reload, and Clear empties it for good", async ({ page }) => {
  await page.goto("/");
  await rollOnce(page, "d6+1");
  const log = page.getByRole("tree", { name: "Roll log" });
  await expect(log).toContainText("d6+1");
  await expect.poll(async () => (await savedLog(page))?.length).toBe(1);

  await page.reload();
  await expect(page.getByRole("tree", { name: "Roll log" })).toContainText("d6+1");

  await expect(page.getByRole("button", { name: "Clear", exact: true })).toHaveCount(0);
  await openClear(page);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("tree", { name: "Roll log" })).toBeVisible();

  await openClear(page);
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();

  await expect.poll(() => savedLog(page)).toBeUndefined();

  await page.reload();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
});

test("only a roll made now fades in, a tapped roll still fades under reduced motion, and a keyboard roll never fades", async ({
  page,
}) => {
  await page.goto("/");
  await rollOnce(page, "d6+1");
  await expect.poll(async () => (await savedLog(page))?.length).toBe(1);
  await page.reload();
  const log = page.getByRole("tree", { name: "Roll log" });
  await expect(log).toContainText("d6+1");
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
});

test("a roll in one tab appears in another, and Clear follows", async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto("/");
  await b.goto("/");
  await expect(b.getByText("Rolls will appear here.")).toBeVisible();

  await rollOnce(a, "2d4");
  await expect(b.getByRole("tree", { name: "Roll log" })).toContainText("2d4");

  await rollOnce(b, "d8");
  await expect(a.getByRole("tree", { name: "Roll log" })).toContainText("d8");
  await expect(a.getByRole("tree", { name: "Roll log" })).toContainText("2d4");

  await openClear(a);
  await a.getByRole("button", { name: "Yes, clear" }).click();
  await expect(b.getByText("Rolls will appear here.")).toBeVisible();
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
  await expect(page.getByRole("tree", { name: "Roll log" })).toContainText("d20");
});

test.describe("settings", () => {
  const bgOf = (page: import("@playwright/test").Page) =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  test("opens from the button and by keyboard, and has no accessibility violations", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Settings/ }).click();
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
    const results = await (await axe(page)).analyze();
    expect(results.violations).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByLabel("Formula").focus();
    await page.keyboard.press("ControlOrMeta+,");
    await expect(page.getByRole("dialog", { name: "Settings" })).toBeVisible();
  });

  test("light and dark follow the OS, with no theme switch and nothing saved", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("rollin-theme", "light"));
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    const dark = await bgOf(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
    expect(await page.evaluate(() => localStorage.getItem("rollin-theme"))).toBeNull();

    await page.getByRole("button", { name: /Settings/ }).click();
    const settings = page.getByRole("dialog", { name: "Settings" });
    await expect(settings.getByRole("group", { name: "Dice keypad" })).toBeVisible();
    await expect(settings.getByRole("radio", { name: /Light|Dark|System/ })).toHaveCount(0);

    await page.emulateMedia({ colorScheme: "light" });
    expect(await bgOf(page)).not.toBe(dark);
  });
});

test.describe("global presets", () => {
  const log = (page: import("@playwright/test").Page) =>
    page.getByRole("tree", { name: "Roll log" });

  async function savePreset(page: import("@playwright/test").Page, name: string, formula: string) {
    await page.getByRole("button", { name: "New preset" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByLabel("Formula").fill(formula);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  test("save, roll, edit, delete and reload", async ({ page }) => {
    await page.addInitScript(() =>
      Object.assign(window, {
        __rollinDice: [
          { sides: 20, face: 7 },
          { sides: 20, face: 12 },
        ],
      }),
    );
    await page.goto("/");
    const sidebar = page.getByRole("complementary", { name: "Presets" });
    await expect(sidebar).toContainText("No presets yet");

    await page.getByLabel("Formula").fill("d20+5");
    await page.getByRole("button", { name: "Save as preset" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Formula")).toHaveValue("d20+5");
    await dialog.getByLabel("Name").fill("Attack");
    const results = await (await axe(page)).analyze();
    expect(results.violations).toEqual([]);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(sidebar.getByRole("button", { name: "attack d20+5" })).toBeVisible();

    await sidebar.getByRole("button", { name: "attack d20+5" }).click();
    await expect(log(page)).toContainText("attack · d20+5");
    await expect(log(page)).toContainText("total 12");
    await expect(page.getByRole("status")).toHaveText("Rolled attack (d20+5): total 12");

    await page.getByLabel("Formula").fill("ATTACK");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("total 17");
    await expect.poll(async () => (await savedLog(page))?.length).toBe(2);

    await page.reload();
    await expect(sidebar.getByRole("button", { name: "attack d20+5" })).toBeVisible();

    await sidebar.getByRole("button", { name: "Edit attack" }).click();
    await dialog.getByLabel("Name").fill("strike");
    await dialog.getByLabel("Formula").fill("d20+7");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(sidebar.getByRole("button", { name: "strike d20+7" })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: "attack d20+5" })).toHaveCount(0);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("textbox", { name: "Formula" })).toBeFocused();

    await sidebar.getByRole("button", { name: "Edit strike" }).click();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog.getByRole("button", { name: "Keep it" }).click();
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await dialog.getByRole("button", { name: "Yes, delete" }).click();
    await expect(dialog).toBeHidden();
    await expect(sidebar).toContainText("No presets yet");
    await expect(page.getByLabel("Formula")).toBeFocused();
    await page.reload();
    await expect(sidebar).toContainText("No presets yet");
  });

  test("names and formulas are checked as the Rust engine checks them", async ({ page }) => {
    await page.goto("/");
    await savePreset(page, "atk", "d20+5");

    await page.getByRole("button", { name: "New preset" }).click();
    const dialog = page.getByRole("dialog");
    const save = dialog.getByRole("button", { name: "Save", exact: true });

    await dialog.getByLabel("Name").fill("roll");
    await expect(dialog).toContainText("it is reserved");
    await expect(save).toBeDisabled();
    await dialog.getByLabel("Name").fill("d6");
    await expect(dialog).toContainText("it would parse as the dice formula d6");
    await dialog.getByLabel("Name").fill("9lives");
    await expect(dialog).toContainText("names must start with a letter");

    await dialog.getByLabel("Name").fill("bad");
    await dialog.getByLabel("Formula").fill("d20+");
    await expect(dialog).toContainText("The formula stops too soon.");
    await expect(save).toBeDisabled();
    const results = await (await axe(page)).analyze();
    expect(results.violations).toEqual([]);

    await dialog.getByLabel("Name").fill("ATK");
    await dialog.getByLabel("Formula").fill("d20+9");
    await expect(dialog).toContainText("already exists");
    await dialog.getByRole("button", { name: "Replace" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "atk d20+9" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^atk d20/ })).toHaveCount(1);
  });

  test("Escape and Cancel close the dialog without saving", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "New preset" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("nope");
    await dialog.getByLabel("Formula").fill("d4");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "New preset" })).toBeFocused();
    await expect(page.getByRole("complementary", { name: "Presets" })).toContainText(
      "No presets yet",
    );
  });

  test("an unknown name suggests a saved one", async ({ page }) => {
    await page.goto("/");
    await savePreset(page, "fireball", "8d6");
    await page.getByLabel("Formula").fill("firebal");
    await page.getByLabel("Formula").press("Enter");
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
    await savePreset(a, "smite", "2d8+3");
    await expect(b.getByRole("button", { name: "smite 2d8+3" })).toBeVisible();

    await b.getByRole("button", { name: "Edit smite" }).click();
    await b.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await b.getByRole("button", { name: "Yes, delete" }).click();
    await expect(a.getByRole("button", { name: "smite 2d8+3" })).toHaveCount(0);
  });
});

test.describe("characters and variables", () => {
  type Page = import("@playwright/test").Page;
  const log = (page: Page) => page.getByRole("tree", { name: "Roll log" });

  async function newCharacter(page: Page, name: string) {
    await page.getByRole("button", { name: "New character" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();
  }

  async function setVariable(page: Page, name: string, value: string) {
    await page.getByRole("button", { name: "New variable" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(name);
    await dialog.getByLabel("Value").fill(value);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  test("create a character, set @str, roll d20+@str and switch", async ({ page }) => {
    await page.addInitScript(() =>
      Object.assign(window, {
        __rollinDice: [
          { sides: 20, face: 10 },
          { sides: 20, face: 10 },
        ],
      }),
    );
    await page.goto("/");
    const characters = page.getByRole("complementary", { name: "Characters" });
    await expect(characters.getByRole("button", { name: /^default/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.getByRole("button", { name: "New character" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("!!!");
    await expect(dialog).toContainText("Use at least one letter or number.");
    await expect(dialog.getByRole("button", { name: "Create" })).toBeDisabled();
    await dialog.getByLabel("Name").fill("Aria Moonwhisper");
    expect((await (await axe(page)).analyze()).violations).toEqual([]);
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();
    await expect(characters.getByRole("button", { name: /^aria/iu })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await setVariable(page, "@STR", "3");
    const variables = page.getByRole("complementary", { name: /^Variables/ });
    await expect(variables).toContainText("@str");

    await page.getByLabel("Formula").fill("d20+@str");
    await page.getByLabel("Formula").press("Enter");
    await expect(log(page)).toContainText("total 13");

    await characters.getByRole("button", { name: /^default/ }).click();
    await expect(variables).toContainText("No variables yet");
    await page.getByLabel("Formula").fill("d20+@str");
    await page.getByLabel("Formula").press("Enter");
    await expect(page.locator("#formula-error")).toContainText(
      "default has no variable called @str yet.",
    );

    await characters.getByRole("button", { name: /^aria/iu }).click();
    await expect(variables).toContainText("@str");
    expect((await (await axe(page)).analyze()).violations).toEqual([]);
  });

  test("an unknown variable gets the defined names and a suggestion", async ({ page }) => {
    await page.goto("/");
    await setVariable(page, "str", "3");
    await page.getByLabel("Formula").fill("d20+@stre");
    await page.getByLabel("Formula").press("Enter");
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
    const presets = page.getByRole("complementary", { name: "Presets" });

    async function savePreset(name: string, formula: string, scope: string) {
      await page.getByRole("button", { name: "New preset" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Name").fill(name);
      await dialog.getByLabel("Formula").fill(formula);
      await dialog.getByLabel(scope).check();
      await dialog.getByRole("button", { name: "Save", exact: true }).click();
      await expect(dialog).toBeHidden();
    }

    await savePreset("attack", "d20+1", "Every character");
    await expect(presets.getByRole("button", { name: "attack d20+1 global" })).toBeVisible();

    await newCharacter(page, "aria");
    await savePreset("attack", "d20+7", "Only aria");
    await expect(presets.getByRole("button", { name: /^attack/ })).toHaveCount(1);
    await expect(presets.getByRole("button", { name: "attack d20+7" })).toBeVisible();

    await page.reload();
    await expect(presets.getByRole("button", { name: "attack d20+7" })).toBeVisible();

    await page
      .getByRole("complementary", { name: "Characters" })
      .getByRole("button", { name: /^default/ })
      .click();
    await expect(presets.getByRole("button", { name: "attack d20+1 global" })).toBeVisible();
  });

  test("characters and variables sync to a second tab", async ({ context }) => {
    const a = await context.newPage();
    const b = await context.newPage();
    await a.goto("/");
    await b.goto("/");
    await newCharacter(a, "aria");
    await setVariable(a, "str", "3");
    const characters = b.getByRole("complementary", { name: "Characters" });
    await expect(characters.getByRole("button", { name: /^aria/iu })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(b.getByRole("complementary", { name: /^Variables/ })).toContainText("@str");

    await b.getByRole("button", { name: "Edit aria" }).click();
    const dialog = b.getByRole("dialog");
    await dialog.getByLabel("Name").fill("bo");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(a.getByRole("complementary", { name: "Characters" })).toContainText("bo");
    await b.getByRole("button", { name: "Edit bo" }).click();
    await b.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await b.getByRole("button", { name: "Yes, delete" }).click();
    await expect(a.getByRole("complementary", { name: "Characters" })).not.toContainText("bo");
    await expect(
      a
        .getByRole("complementary", { name: "Characters" })
        .getByRole("button", { name: /^default/ }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});

test("Up and Down in the formula box step through past rolls and back to the draft", async ({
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
  await expect(formula).toHaveValue("2d6+3");
  await formula.press("ArrowDown");
  await expect(formula).toHaveValue("d4");
});

test("in a box of several lines, Up and Down move between lines before reaching past rolls", async ({
  page,
}) => {
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  await formula.fill("d20");
  await formula.press("Enter");

  await formula.fill("");
  await formula.pressSequentially("d6");
  await formula.press("Shift+Enter");
  await formula.pressSequentially("d8");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("d6\nd8");
  await formula.press("ArrowUp");
  await expect(formula).toHaveValue("d20");
  await formula.press("ArrowDown");
  await expect(formula).toHaveValue("d6\nd8");
});

test("the empty log offers example rolls that roll when tapped", async ({ page }) => {
  await page.addInitScript(() =>
    Object.assign(globalThis, {
      __rollinDice: [3, 4, 5, 6].map((face) => ({ sides: 6, face })),
    }),
  );
  await page.goto("/");
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  await expect(page.getByText(/kh3 keeps the highest three/u)).toBeVisible();

  await page.getByRole("button", { name: "Roll 4d6kh3" }).click();
  const log = page.getByRole("tree", { name: "Roll log" });
  await expect(log).toContainText("4d6kh3");
  await expect(log).toContainText("total 15");
  await expect(page.getByRole("button", { name: "Roll 4d6kh3" })).toHaveCount(0);
});

test("a new roll re-renders only the rows that change, not the whole log", async ({ page }) => {
  await page.goto("/");
  const formula = page.getByLabel("Formula");
  const rows = page.getByRole("tree", { name: "Roll log" }).getByRole("treeitem");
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
  expect(renders).toBeLessThan(5);
});
