import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { roll } from "@rollin/engine";

import { openPanel } from "./helpers";
import { log } from "./layout";
import { openSeeded } from "./seed";

const PRIVATE = [
  "zorblax",
  "quibblestat",
  "wobblestrike",
  "globbydart",
  "snarfle",
  "17d4+93",
  "2d10+83",
  "19d8+77",
];

const VARS = { quibblestat: 73 };
const PRESETS = { wobblestrike: "17d4+93" };

interface PostHogOptions {
  mask_all_text: boolean;
  autocapture: { element_attribute_ignorelist: string[] };
  session_recording: {
    maskAllInputs: boolean;
    maskTextSelector: string;
    maskAttributeFn: (name: string, value: string, element: Element) => string;
    blockSelector: string;
  };
}

declare const posthog: Record<string, [string, PostHogOptions][]>;

function watchPage() {
  const started = "_i";
  const options = posthog[started]?.[0]?.[1];
  if (!options) throw new Error("PostHog was never given its options");
  const { session_recording: recording, autocapture } = options;
  const clicks: string[] = [];
  const inputs: string[] = [];

  addEventListener(
    "input",
    ({ target }) => {
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (target.closest(recording.blockSelector)) return;
      if (!recording.maskAllInputs || target.type === "file") inputs.push(`typed ${target.value}`);
    },
    true,
  );
  addEventListener(
    "click",
    (event) => {
      for (const el of event.composedPath().filter((part) => part instanceof Element)) {
        if (!options.mask_all_text) clicks.push(`click text ${el.textContent}`);
        for (const { name, value } of el.attributes) {
          if (!autocapture.element_attribute_ignorelist.includes(name)) {
            clicks.push(`click ${name} ${value}`);
          }
        }
      }
    },
    true,
  );

  function recorded(node: Node): string[] {
    if (node instanceof Text) {
      return node.parentElement?.closest(recording.maskTextSelector) ? [] : [`text ${node.data}`];
    }
    if (!(node instanceof Element) || node.matches(recording.blockSelector)) return [];
    const attributes = [...node.attributes].map(
      ({ name, value }) => `${name} ${recording.maskAttributeFn(name, value, node)}`,
    );
    return [...attributes, ...[...node.childNodes].flatMap((child) => recorded(child))];
  }

  Object.assign(globalThis, {
    __sent: () => [...recorded(document.documentElement), ...clicks, ...inputs],
    __recordedRows: () =>
      [...document.querySelectorAll("[role=treeitem]")].filter(
        (row) => !row.closest(recording.blockSelector),
      ).length,
  });
}

async function openWithData(page: Page) {
  await page.route("**/_sm/**", async (route) => {
    await route.abort();
  });
  const rollLog = Array.from({ length: 30 }, (_, i) => ({
    id: i + 1,
    input: `19d8+77 # snarfle ${i + 1}.`,
    report: roll("19d8+77", () => 1),
  }));
  await openSeeded(
    page,
    {
      characters: {
        active: "zorblax",
        characters: [
          { name: "zorblax", title: "Zorblax", vars: VARS, presets: PRESETS },
          { name: "other", vars: {}, presets: {} },
        ],
      },
      globalPresets: { globbydart: "2d10+83" },
      rollLog,
    },
    "snarfle 30.",
  );
  await page.getByLabel("Formula").press("Shift");
  await page.waitForFunction("window.posthog?._i?.length > 0");
  await page.evaluate(watchPage);
}

async function sent(page: Page): Promise<string[]> {
  const all = await page.evaluate<string[]>("__sent()");
  return all;
}

async function expectPrivate(page: Page, shown: string) {
  await expect(page.locator("body")).toContainText(shown, { ignoreCase: true });
  const all = await sent(page);
  expect(all.filter((s) => PRIVATE.some((name) => s.toLowerCase().includes(name)))).toEqual([]);
}

async function expectEditorPrivate(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  const panel = await openPanel(page);
  await expectPrivate(page, name);
  const edit = panel.getByRole("button", { name: `Edit ${name}` });
  await edit.hover();
  await expect(page.getByRole("tooltip").filter({ hasText: `Edit ${name}` })).toBeVisible();
  await edit.click();
  await expect(panel).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expectPrivate(page, name);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test("no saved name or formula is recorded, wherever the app shows it", async ({ page }) => {
  await openWithData(page);
  await expectPrivate(page, "Zorblax");
  expect(await sent(page)).toContain("name formula");

  await expectEditorPrivate(page, "Zorblax");
  await expectEditorPrivate(page, "@quibblestat");
  await expectEditorPrivate(page, "wobblestrike");
  await expectEditorPrivate(page, "globbydart");

  const dialog = page.getByRole("dialog");
  await page.keyboard.press("Control+k");
  await dialog.getByRole("combobox").fill("wobble");
  await expect(dialog.getByRole("option").first()).toHaveAttribute("id", /wobblestrike/u);
  await expectPrivate(page, "wobblestrike");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expectPrivate(page, "wobblestrike (17d4+93)");

  await page.getByLabel("Formula").fill("d20+@quib");
  await expect(page.getByRole("option")).toHaveText(["@quibblestat"]);
  await expectPrivate(page, "@quibblestat");
  await page.getByLabel("Formula").fill("19d8+77+@snarfle");
  await page.getByLabel("Formula").press("Enter");
  await expect(page.locator("#formula-error")).toBeVisible();
  await expectPrivate(page, "snarfle");
});

test("no file name is recorded when a character is exported or a backup is chosen", async ({
  page,
}) => {
  await openWithData(page);
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "Edit Zorblax" }).click();
  await expect(panel).toHaveCount(0);
  const dialog = page.getByRole("dialog");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toContain("zorblax");
  await expectPrivate(page, "Exported Zorblax.");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Settings" }).click();
  await dialog.getByLabel("Backup file").setInputFiles({
    name: "zorblax.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expectPrivate(page, "That file isn’t a rollin backup.");
});

test("the roll log is left out of recordings and the rest of the page is kept", async ({
  page,
}) => {
  await openWithData(page);
  await expect(log(page).getByRole("treeitem")).toHaveCount(30);
  expect(await page.evaluate("__recordedRows()")).toBe(0);
  await page.getByLabel("Formula").fill("d20");
  await page.getByLabel("Formula").press("Enter");
  await expect(log(page).getByRole("treeitem")).toHaveCount(31);
  expect(await page.evaluate("__recordedRows()")).toBe(0);
  expect(await sent(page)).toContain("data-shortcuts ");

  await log(page).getByRole("treeitem").nth(-2).click();
  await expect(page.locator("[data-earlier-roll]")).toContainText("snarfle 30.");
  await expectPrivate(page, "snarfle 30.");
});
