import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { expectClean } from "./axe";
import { openPanel, presetRow, rollOnce, script, stored } from "./helpers";
import {
  expectNewestAboveFormulaBar,
  expectNoPageScroll,
  leftEdge,
  log,
  openWithPresets,
  rightEdge,
  rollMany,
} from "./layout";
import { openSeeded } from "./seed";

async function expectCleanInBothThemes(page: Page): Promise<void> {
  await page.emulateMedia({ colorScheme: "light" });
  await expectClean(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expectClean(page);
}

const ringIsCut = (el: Element): boolean => {
  const REACH = 4;
  const ring = el.getBoundingClientRect();
  const clips = (box: Element): boolean => {
    if (getComputedStyle(box).overflowX === "visible") return false;
    const edge = box.getBoundingClientRect();
    return (
      ring.top - REACH < edge.top ||
      ring.bottom + REACH > edge.bottom ||
      ring.left - REACH < edge.left ||
      ring.right + REACH > edge.right
    );
  };
  for (let box = el.parentElement; box !== null; box = box.parentElement) {
    if (clips(box)) return true;
  }
  return false;
};

async function cutRings(buttons: Locator): Promise<boolean[]> {
  const all = await buttons.all();
  return Promise.all(all.map(async (button) => button.evaluate(ringIsCut)));
}

test("a long log keeps the newest roll above the formula bar, and Jump to newest brings it back", async ({
  page,
}) => {
  await page.goto("/");
  await rollMany(page, 40);
  const jump = page.getByRole("button", { name: "Jump to newest" });
  const scroller = page.locator("[data-roll-scroll]");
  const header = page.locator("header");
  const scrollToTop = async () => {
    await scroller.evaluate((el) => {
      el.scrollTop = 0;
    });
  };

  await expectNoPageScroll(page);
  await expectNewestAboveFormulaBar(page, "d20+40");
  await expect(jump).toHaveCount(0);
  await expect(scroller).toHaveAttribute("data-edge-top", "");
  await expect(scroller).not.toHaveAttribute("data-edge-bottom", "");
  expect((await scroller.boundingBox())?.width).toBeLessThanOrEqual(420);

  const before = await header.boundingBox();
  await scrollToTop();
  await expect(jump).toBeVisible();
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(scroller).not.toHaveAttribute("data-edge-top", "");
  await expect(scroller).toHaveAttribute("data-edge-bottom", "");
  expect((await header.boundingBox())?.y).toBe(before?.y);
  await expectNoPageScroll(page);

  expect(await rightEdge(jump)).toBeLessThan(
    await leftEdge(scroller.locator("[data-total]").first()),
  );

  await jump.click();
  await expect(jump).toHaveCount(0);
  await expectNewestAboveFormulaBar(page, "d20+40");

  await scrollToTop();
  await rollOnce(page, "d20+41");
  await expectNewestAboveFormulaBar(page, "d20+41");
});

test("a long list of presets scrolls inside its row and inside the panel, never the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await openWithPresets(page, 30);
  await expect(page.getByRole("button", { name: "preset30 1d20+30" })).toBeAttached();
  await expectNoPageScroll(page);
  const inRow = presetRow(page).getByRole("button", { name: "preset30 1d20+30" });
  await expect(inRow).not.toBeInViewport();
  await inRow.scrollIntoViewIfNeeded();
  await expect(inRow).toBeInViewport({ ratio: 1 });
  await expectNoPageScroll(page);
  await expect(page.getByRole("button", { name: "Settings" })).toBeInViewport();
  await expect(page.getByLabel("Formula")).toBeInViewport();

  const panel = await openPanel(page);
  const inPanel = panel.getByRole("button", { name: "preset30 1d20+30" });
  await expect(inPanel).not.toBeInViewport();
  await inPanel.scrollIntoViewIfNeeded();
  await expect(inPanel).toBeInViewport({ ratio: 1 });
  await expectNoPageScroll(page);
});

test("an empty variables or presets section takes one line", async ({ page }) => {
  await page.goto("/");
  const panel = await openPanel(page);
  const presets = panel.getByRole("complementary", { name: "Presets" });
  await expect(presets).toContainText("No presets yet");
  const box = await presets.boundingBox();
  expect(box?.height).toBeLessThan(60);
  const variables = panel.getByRole("complementary", { name: /^Variables/ });
  expect((await variables.boundingBox())?.height).toBeLessThan(60);
});

test("there is no keypad under Auto; its button shows it below the log, and the choice survives a reload", async ({
  page,
}) => {
  await page.goto("/");
  const pad = page.getByRole("group", { name: "Dice keypad" });
  await expect(pad).toHaveCount(0);
  const toggle = page.getByRole("button", { name: "Keypad" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  await rollMany(page, 25);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(pad).toBeVisible();
  const logBox = await log(page).boundingBox();
  const padBox = await pad.boundingBox();
  expect(logBox && padBox && logBox.y + logBox.height <= padBox.y).toBe(true);
  await expectNoPageScroll(page);
  await expectNewestAboveFormulaBar(page, "d20+25");
  await expectClean(page);

  await expect
    .poll(async () => ((await stored(page, "settings")) as { keypad?: string })?.keypad)
    .toBe("on");

  await page.reload();
  await expect(page.getByRole("group", { name: "Dice keypad" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Keypad" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("the Keypad setting and the keypad button stay in sync", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Settings/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel(/^Auto/)).toBeChecked();
  await dialog.getByLabel("On", { exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Keypad" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Keypad" }).click();
  await page.getByRole("button", { name: /^Settings/ }).click();
  await expect(page.getByRole("dialog").getByLabel("Off", { exact: true })).toBeChecked();
});

test("shortcut hints read ⌘ on a Mac", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" }),
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Commands" })).toContainText("⌘K");
  await expect(page.getByRole("button", { name: "Settings" })).toContainText("⌘,");
});

test("shortcut hints read Ctrl on Windows and Linux, and the shortcuts work", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "platform", { get: () => "Win32" }),
  );
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Commands" })).toContainText("Ctrl+K");
  await expect(page.getByRole("button", { name: "Settings" })).toContainText("Ctrl+,");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a critical hit fills the big roll with the accent, then its total in the feed, in both themes", async ({
  page,
}) => {
  await script(page, [20, 20], [20, 1]);
  await openSeeded(
    page,
    {
      characters: {
        active: "throkmaren",
        characters: [{ name: "throkmaren", vars: {}, presets: {}, system: "dnd5e" }],
      },
    },
    "throkmaren",
  );

  await rollOnce(page, "d20+5 atk");
  const roll = log(page).locator('[data-crit="hit"]');
  await expect(roll).toContainText("Critical hit");
  await expect(page.locator("[data-mood]")).toHaveAttribute("data-mood", "hit");
  await expectCleanInBothThemes(page);

  await rollOnce(page, "d20+5 atk");
  await expect(roll).toContainText("Critical hit");
  await expect(roll.locator("[data-total]")).toHaveClass(/piece-hit/u);
  await expect(page.locator("[data-mood]")).toHaveAttribute("data-mood", "miss");
  await expectCleanInBothThemes(page);
});

test("a total of many digits shows whole beside another roll", async ({ page }) => {
  await script(page, [10, 9], [20, 8]);
  await page.goto("/");
  await rollOnce(page, "d10*10000000, d20");
  const totals = log(page).locator("[data-total]");
  await expect(totals).toHaveCount(2);
  const area = page.locator("[data-rolls] .scroll-fade");
  expect(await leftEdge(totals.first())).toBeGreaterThanOrEqual(await leftEdge(area));
  expect(await rightEdge(totals.first())).toBeLessThan(await leftEdge(totals.last()));
  expect(await rightEdge(totals.last())).toBeLessThanOrEqual(await rightEdge(area));
});

test("focus rings show whole on the shortcuts and in the panel's lists", async ({ page }) => {
  const aria = { name: "aria", title: "Aria", vars: { dex: 2 }, presets: { stab: "d20" } };
  await openSeeded(page, { characters: { active: "aria", characters: [aria] } }, "stab");
  const row = page.locator("[data-shortcuts]").getByRole("button");
  await expect(row).toHaveCount(3);
  expect(await cutRings(row)).toStrictEqual([false, false, false]);
  const panel = await openPanel(page);
  await panel.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map(async (a) => a.finished));
  });
  const lists = panel.getByRole("listitem").getByRole("button");
  await expect(lists.first()).toBeVisible();
  expect(await cutRings(lists)).not.toContain(true);
});

test("resizing to a narrow window keeps the formula and the log", async ({ page }) => {
  await page.goto("/");
  await rollMany(page, 5);
  await page.getByLabel("Formula").fill("2d6+4");
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(page.getByLabel("Formula")).toHaveValue("2d6+4");
  await expect(log(page)).toContainText("d20+5");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByLabel("Formula")).toHaveValue("2d6+4");
  await expect(log(page).getByRole("treeitem")).toHaveCount(5);
});

function noPanelShift(when: string, sample: boolean): void {
  test(`nothing on the page shifts while it loads${when}`, async ({ page }) => {
    await page.addInitScript((on) => Object.assign(globalThis, { rollinTestSample: on }), sample);
    await page.goto("/");
    await expect(page.getByRole("button", { name: /^Character:/u })).toBeEnabled();
    const shifts = await page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const seen: string[] = [];
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries() as unknown as {
              value: number;
              hadRecentInput: boolean;
              sources: { node?: Node | null; previousRect: DOMRect; currentRect: DOMRect }[];
            }[]) {
              if (entry.hadRecentInput) continue;
              const inPanel = entry.sources.filter(
                (s) =>
                  s.node instanceof Element &&
                  s.node.closest("header, [data-shortcuts], form, [data-roll-area]") &&
                  Math.abs(s.currentRect.y - s.previousRect.y) > 4,
              );
              if (inPanel.length === 0) continue;
              const text = inPanel.map((s) => s.node?.textContent?.slice(0, 30) ?? "?");
              seen.push(`${entry.value.toFixed(4)}: ${text.join(", ")}`);
            }
          }).observe({ type: "layout-shift", buffered: true });
          setTimeout(() => resolve(seen), 500);
        }),
    );
    expect(shifts).toEqual([]);
  });
}

test.describe("loading", () => {
  noPanelShift("", false);
  noPanelShift(" on a first visit with the sample", true);
});
