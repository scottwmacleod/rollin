import { readFileSync, writeFileSync } from "node:fs";

import { expect, type Page, type TestInfo, test } from "@playwright/test";

import { expectClean } from "./axe";
import {
  failSaving,
  closePanel,
  newCharacter,
  openPanel,
  pressInPanel,
  presetRow,
  rollOnce,
  savePreset,
  script,
  setVariable,
  stored,
  variableRow,
} from "./helpers";
import { log } from "./layout";
import { openSeeded } from "./seed";

const active = (page: Page) => page.getByRole("button", { name: /^Character:/u });

async function openCharacters(page: Page) {
  const panel = await openPanel(page);
  return panel.getByRole("complementary", { name: "Characters" });
}

async function expectInPanel(page: Page, name: RegExp) {
  const characters = await openCharacters(page);
  await expect(characters.getByRole("button", { name })).toBeVisible();
  await closePanel(page);
}

const SAVED = {
  globalPresets: { fireball: "8d6" },
  characters: {
    active: "aria",
    characters: [
      { name: "default", vars: {}, presets: {} },
      { name: "aria", title: "Aria", vars: { str: 3 }, presets: {} },
    ],
  },
};

async function openSaved(page: Page, more: Record<string, unknown> = {}) {
  await openSeeded(page, { ...SAVED, ...more }, "fireball");
}

async function seedByHand(page: Page) {
  await savePreset(page, { name: "Fireball", formula: "8d6", scope: "Every character" });
  await newCharacter(page, "Aria");
  await setVariable(page, "str", "3");
}

async function clearStorage(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open("rollin");
        open.onsuccess = () => {
          const tx = open.result.transaction("kv", "readwrite");
          tx.objectStore("kv").clear();
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
  );
}

async function openSettings(page: Page) {
  await page.getByRole("button", { name: /Settings/ }).click();
  return page.getByRole("dialog");
}

test("export, clear storage, import: the same characters and presets come back", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await seedByHand(page);
  await expect(presetRow(page)).toContainText("fireball");

  const dialog = await openSettings(page);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export backup" }).click();
  const file = testInfo.outputPath("backup.json");
  await (await download).saveAs(file);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  expect(saved).toMatchObject({ format: "rollin-backup", version: 2, kind: "full" });
  expect(saved.data.rollLog).toBeUndefined();

  await clearStorage(page);
  await page.reload();
  await expect(presetRow(page)).toHaveText("New preset");

  const again = await openSettings(page);
  await again.getByLabel("Backup file").setInputFiles(file);
  await expect(again).toContainText("2 characters, 1 variable");
  await expectClean(page);
  await again.getByRole("button", { name: "Replace my data" }).click();
  await expect(again).toContainText("Imported");
  await again.getByRole("button", { name: "Done" }).click();

  await expect(presetRow(page)).toContainText("fireball");
  await expect(active(page)).toHaveAccessibleName("Character: Aria");
  await expect(variableRow(page)).toContainText("@str");

  await page.reload();
  await expect(presetRow(page)).toContainText("fireball");
  await expect(variableRow(page)).toContainText("@str");
});

test("a replace that fails part way leaves the saved data as it was", async ({ page }) => {
  await openSaved(page);
  await failSaving(page, "globalPresets");
  const backup = {
    format: "rollin-backup",
    version: 2,
    kind: "full",
    data: {
      characters: { active: "borin", characters: [{ name: "borin", vars: {}, presets: {} }] },
      globalPresets: {},
      settings: {},
    },
  };
  const dialog = await openSettings(page);
  await dialog.getByLabel("Backup file").setInputFiles({
    name: "borin.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await dialog.getByRole("button", { name: "Replace my data" }).click();
  await expect(dialog).toContainText("Nothing was changed");

  await page.reload();
  const characters = await openCharacters(page);
  await expect(characters.getByRole("button", { name: /^aria/iu })).toBeVisible();
  await expect(characters).not.toContainText(/borin/iu);
});

test("a malformed or newer file is refused and nothing changes", async ({ page }, testInfo) => {
  await openSaved(page);
  const dialog = await openSettings(page);

  const bad = testInfo.outputPath("bad.json");
  writeFileSync(bad, "{nope");
  await dialog.getByLabel("Backup file").setInputFiles(bad);
  await expect(dialog.getByRole("status")).toContainText("isn’t valid JSON");

  const newer = testInfo.outputPath("newer.json");
  writeFileSync(newer, JSON.stringify({ format: "rollin-backup", version: 99, data: {} }));
  await dialog.getByLabel("Backup file").setInputFiles(newer);
  await expect(dialog.getByRole("status")).toContainText("newer rollin");
  await expect(dialog.getByRole("button", { name: "Replace my data" })).toHaveCount(0);

  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(presetRow(page)).toContainText("fireball");
});

test("a partial file shows its summary, offers no replace and says why", async ({
  page,
}, testInfo) => {
  await openSaved(page);
  const dialog = await openSettings(page);

  const partial = testInfo.outputPath("partial.json");
  writeFileSync(
    partial,
    JSON.stringify({
      format: "rollin-backup",
      version: 2,
      kind: "partial",
      data: {
        characters: { characters: [{ name: "Borin", vars: { str: 4 }, presets: {} }] },
        globalPresets: { smite: "2d8" },
      },
    }),
  );
  await dialog.getByLabel("Backup file").setInputFiles(partial);
  const info = dialog.getByRole("group", { name: "Partial file" });
  await expect(info).toContainText("1 character, 1 variable, 0 character presets, 1 global preset");
  await expect(info).toContainText("Replace needs a full backup");
  await expect(dialog.getByRole("status")).toContainText("You can add it to your data");
  await expect(dialog.getByRole("button", { name: "Replace my data" })).toHaveCount(0);
  await expectClean(page);

  await info.getByRole("button", { name: "Close" }).click();
  await expect(info).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Import backup…" })).toBeFocused();
  await dialog.getByLabel("Backup file").setInputFiles(partial);
  await expect(info).toBeVisible();

  const empty = testInfo.outputPath("empty.json");
  writeFileSync(
    empty,
    JSON.stringify({ format: "rollin-backup", version: 2, kind: "partial", data: {} }),
  );
  await dialog.getByLabel("Backup file").setInputFiles(empty);
  await expect(dialog.getByRole("status")).toContainText("nothing to read");
  await expect(info).toHaveCount(0);

  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(presetRow(page)).toContainText("fireball");
});

async function pickPartial(
  page: Page,
  testInfo: TestInfo,
  data: { characters?: unknown[]; globalPresets?: Record<string, string> },
) {
  const file = testInfo.outputPath("add.json");
  writeFileSync(
    file,
    JSON.stringify({
      format: "rollin-backup",
      version: 2,
      kind: "partial",
      data: {
        ...(data.characters ? { characters: { characters: data.characters } } : {}),
        ...(data.globalPresets ? { globalPresets: data.globalPresets } : {}),
      },
    }),
  );
  const dialog = await openSettings(page);
  await dialog.getByLabel("Backup file").setInputFiles(file);
  return dialog;
}

const clashing = {
  characters: [{ name: "aria", vars: { str: 9 }, presets: {} }],
  globalPresets: { fireball: "10d6" },
};

test("add: a partial file with new names comes in and nothing else changes", async ({
  page,
}, testInfo) => {
  await openSaved(page);
  const dialog = await pickPartial(page, testInfo, {
    characters: [{ name: "borin", vars: { str: 4 }, presets: {} }],
    globalPresets: { smite: "2d8" },
  });
  await dialog.getByRole("button", { name: "Add to my data" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Added 1 character and 1 global preset.");
  await expect(dialog.getByRole("button", { name: "Import backup…" })).toBeFocused();
  await dialog.getByRole("button", { name: "Done" }).click();

  await expect(presetRow(page)).toContainText("smite");
  await expect(presetRow(page)).toContainText("fireball");
  await expectInPanel(page, /^borin/u);
  await expect(active(page)).toHaveAccessibleName("Character: Aria");
  await page.reload();
  await expect(presetRow(page)).toContainText("smite");
  await expectInPanel(page, /^borin/u);
});

test("add: a full backup offers add and replace", async ({ page }, testInfo) => {
  await openSaved(page);
  const dialog = await openSettings(page);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export backup" }).click();
  const file = testInfo.outputPath("full.json");
  await (await download).saveAs(file);
  await dialog.getByLabel("Backup file").setInputFiles(file);
  await expect(dialog.getByRole("button", { name: "Add to my data" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Replace my data" })).toBeVisible();
});

for (const [choice, summary, outcome] of [
  ["Keep mine", "Kept 2 of yours.", "keeps yours"],
  [
    "Take the file’s",
    "Replaced 1 character and 1 global preset with the file’s.",
    "takes the file",
  ],
  ["Keep both", "Added 1 character and 1 global preset (2 under a new name).", "keeps both"],
] as const) {
  test(`add: a clash ${outcome}`, async ({ page }, testInfo) => {
    await openSaved(page);
    const dialog = await pickPartial(page, testInfo, clashing);
    await dialog.getByRole("button", { name: "Add to my data" }).click();

    const first = dialog.getByRole("group", { name: "You already have a character called aria." });
    await expect(first).toBeVisible();
    await expect(first.getByRole("button", { name: "Keep mine" })).toBeFocused();
    await first.getByRole("button", { name: choice, exact: true }).click();

    const second = dialog.getByRole("group", {
      name: "You already have a global preset called fireball.",
    });
    await expect(second).toBeVisible();
    await expect(second.getByRole("button", { name: "Keep mine" })).toBeFocused();
    await second.getByRole("button", { name: choice, exact: true }).click();

    await expect(dialog.getByRole("status")).toHaveText(summary);
    await expect(dialog.getByRole("button", { name: "Import backup…" })).toBeFocused();
    await dialog.getByRole("button", { name: "Done" }).click();

    const presets = presetRow(page);
    if (choice === "Keep both") {
      const roster = await openCharacters(page);
      await expect(roster.getByRole("button", { name: /^aria-2/u })).toBeVisible();
      await closePanel(page);
      await expect(presets).toContainText("fireball-2");
      await expect(presets).toContainText("10d6");
      await expect(presets).toContainText("8d6");
    } else if (choice === "Take the file’s") {
      await expect(presets).toContainText("10d6");
      await expect(presets).not.toContainText("8d6");
      await expect(variableRow(page)).toContainText("9");
    } else {
      await expect(presets).toContainText("8d6");
      await expect(presets).not.toContainText("10d6");
      await expect(variableRow(page)).toContainText("3");
    }
    await page.reload();
    await expect(active(page)).toHaveAccessibleName(/^Character: aria$/iu);
  });
}

test("add: same for all applies to the rest of that kind only", async ({ page }, testInfo) => {
  await openSaved(page);
  const dialog = await pickPartial(page, testInfo, {
    characters: [
      { name: "aria", vars: { str: 9 }, presets: {} },
      { name: "default", vars: { dex: 1 }, presets: {} },
    ],
    globalPresets: { fireball: "10d6" },
  });
  await dialog.getByRole("button", { name: "Add to my data" }).click();
  const first = dialog.getByRole("group", { name: "You already have a character called aria." });
  await first.getByLabel("Do the same for the other 1 character").check();
  await first.getByRole("button", { name: "Keep both" }).click();
  const preset = dialog.getByRole("group", {
    name: "You already have a global preset called fireball.",
  });
  await expect(preset).toBeVisible();
  await expect(preset.getByLabel(/Do the same/)).toHaveCount(0);
  await preset.getByRole("button", { name: "Keep mine" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Added 2 characters (2 under a new name); kept 1 of yours.",
  );
  await dialog.getByRole("button", { name: "Done" }).click();
  const characters = await openCharacters(page);
  await expect(characters.getByRole("button", { name: /^aria-2/u })).toBeVisible();
  await expect(characters.getByRole("button", { name: /^default-2/u })).toBeVisible();
});

test("add: cancelling part way changes nothing", async ({ page }, testInfo) => {
  await openSaved(page);
  const dialog = await pickPartial(page, testInfo, {
    ...clashing,
    characters: [...clashing.characters, { name: "borin", vars: {}, presets: {} }],
  });
  await dialog.getByRole("button", { name: "Add to my data" }).click();
  await dialog.getByRole("button", { name: "Take the file’s" }).click();
  await expect(dialog.getByRole("group", { name: /global preset called fireball/ })).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog.getByRole("status")).toContainText("Nothing was changed");
  await expect(dialog.getByRole("button", { name: "Import backup…" })).toBeFocused();
  await dialog.getByRole("button", { name: "Done" }).click();

  const check = async () => {
    await expect(presetRow(page)).toContainText("8d6");
    await expect(presetRow(page)).not.toContainText("10d6");
    const characters = await openCharacters(page);
    await expect(characters.getByRole("button", { name: /^borin/u })).toHaveCount(0);
    await closePanel(page);
    await expect(variableRow(page)).toContainText("3");
  };
  await check();
  await page.reload();
  await check();
});

test("add: the clash prompt passes axe and has touch-sized controls on a phone", async ({
  page,
}, testInfo) => {
  await openSaved(page);
  await page.setViewportSize({ width: 375, height: 700 });
  const dialog = await pickPartial(page, testInfo, {
    characters: [
      { name: "aria", vars: { str: 9 }, presets: {} },
      { name: "default", vars: { dex: 1 }, presets: {} },
    ],
  });
  await dialog.getByRole("button", { name: "Add to my data" }).click();
  const prompt = dialog.getByRole("group", { name: /You already have a character/ });
  await expect(prompt).toBeVisible();
  await expectClean(page);
  await expect(dialog.getByRole("button", { name: "Import backup…" })).toBeDisabled();
  const label = await prompt.getByText(/Do the same for the other/).boundingBox();
  expect(label?.height).toBeGreaterThanOrEqual(44);
  for (const name of ["Keep mine", "Take the file’s", "Keep both", "Cancel"]) {
    const box = await prompt.getByRole("button", { name, exact: true }).boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});

test("the backup reminder shows for old unsaved data and can be dismissed", async ({ page }) => {
  await openSaved(page);
  await expect(page.getByText("Save a backup file?")).toHaveCount(0);

  await openSaved(page, { backupState: { unsavedSince: Date.now() - 7 * 86_400_000 } });
  const reminder = page.getByText("Save a backup file?");
  await expect(reminder).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(reminder).toHaveCount(0);
  await expect
    .poll(() => stored(page, "backupState"))
    .toMatchObject({ dismissedAt: expect.any(Number) });
  await page.reload();
  await expect(reminder).toHaveCount(0);
});

test("settings credits its maker with a link", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Settings/ }).click();
  const link = page.getByRole("dialog").getByRole("link", { name: "shipped by sm" });
  await expect(link).toHaveAttribute("href", "https://scottmacleod.co");
});

test("a first visit credits its maker beside the examples, until the first roll", async ({
  page,
}) => {
  await page.goto("/");
  const link = page.getByRole("main").getByRole("link", { name: "shipped by sm" });
  await expect(link).toHaveAttribute("href", "https://scottmacleod.co");
  await expect(link).toHaveAttribute("target", "_blank");
  await page.getByRole("button", { name: "Roll 1d20+5", exact: true }).click();
  await expect(log(page)).toContainText("1d20+5");
  await expect(link).toHaveCount(0);
});

test("export one character, clear storage, add the file: it rolls the same", async ({
  page,
}, testInfo) => {
  await script(page, [20, 19], [8, 2], [8, 5]);
  await page.goto("/");
  await pressInPanel(page, "New character");
  let dialog = page.getByRole("dialog", { name: "New character" });
  await expect(dialog.getByRole("button", { name: "Export" })).toHaveCount(0);
  await dialog.getByLabel("Name").fill("Grog");
  await dialog.getByLabel("Game system").selectOption("dnd5e");
  await dialog.getByLabel("Crit range").fill("19");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
  await setVariable(page, "str", "5");
  await savePreset(page, { name: "atk", formula: "d20+@str, 1d8+3" });

  await pressInPanel(page, "Edit grog");
  dialog = page.getByRole("dialog", { name: /^Edit/u });
  await dialog.getByLabel("Name").fill("unsaved");
  await expectClean(page);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export" }).click();
  const got = await download;
  expect(got.suggestedFilename()).toMatch(/^rollin-character-grog-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(dialog.getByRole("status")).toHaveText("Exported Grog.");
  await expect(dialog.getByRole("button", { name: "Export" })).toBeFocused();
  const file = testInfo.outputPath("grog.json");
  await got.saveAs(file);
  const saved = JSON.parse(readFileSync(file, "utf8"));
  expect(saved).toMatchObject({ format: "rollin-backup", version: 2, kind: "partial" });
  expect(saved.data.globalPresets).toBeUndefined();
  expect(saved.data.characters.active).toBeUndefined();
  expect(saved.data.characters.characters).toEqual([
    {
      name: "grog",
      title: "Grog",
      vars: { str: 5 },
      presets: { atk: "d20+@str, 1d8+3" },
      system: "dnd5e",
      critRange: 19,
    },
  ]);
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await clearStorage(page);
  await page.reload();
  await expect(presetRow(page)).toHaveText("New preset");

  const settings = await openSettings(page);
  await settings.getByLabel("Backup file").setInputFiles(file);
  await expect(settings.getByRole("button", { name: "Replace my data" })).toHaveCount(0);
  await settings.getByRole("button", { name: "Add to my data" }).click();
  await expect(settings.getByRole("status")).toHaveText("Added 1 character.");
  await settings.getByRole("button", { name: "Done" }).click();

  await pressInPanel(page, /^grog/iu);
  await closePanel(page);
  await expect(presetRow(page)).toContainText("atk");
  await rollOnce(page, "d20+@str, 1d8+3");
  await expect(log(page)).toContainText("Critical hit");
  await pressInPanel(page, "Edit grog");
  dialog = page.getByRole("dialog", { name: /^Edit/u });
  await expect(dialog.getByLabel("Game system")).toHaveValue("dnd5e");
  await expect(dialog.getByLabel("Crit range")).toHaveValue("19");
});
