import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { rollOnce, stored } from "./helpers";
import { log } from "./layout";
import { COUNT, expectWholeLog, likeSafari, rows, savedRolls } from "./part-log";
import { openSeeded } from "./seed";

const NARROWER = { width: 900, height: 720 };
const SIDEWAYS = { width: 844, height: 390 };
const UPRIGHT = { width: 390, height: 844 };
const SETTLED = { timeout: 15_000 };

function drawnRows(): number {
  return [...document.querySelectorAll(".log-row > :first-child")].filter((el) =>
    el.checkVisibility({ contentVisibilityAuto: true }),
  ).length;
}

const drawn = async (page: Page): Promise<number> => page.evaluate(drawnRows);

async function expectAllDrawn(page: Page, count = COUNT): Promise<void> {
  await expect.poll(async () => drawn(page), SETTLED).toBe(count - 1);
}

async function openDrawn(page: Page, formula = "d20", count = COUNT): Promise<void> {
  await openSeeded(page, { rollLog: savedRolls(formula, count) }, `roll ${count}.`);
  await expectWholeLog(page, count);
  await expectAllDrawn(page, count);
}

function noteDrawnAtNextChange(): void {
  const change = new AbortController();
  const listen = { signal: change.signal };
  const note = () => {
    change.abort();
    const all = [...document.querySelectorAll(".log-row > :first-child")];
    const now = all.filter((el) => el.checkVisibility({ contentVisibilityAuto: true }));
    document.documentElement.dataset.drawn = String(now.length);
  };
  delete document.documentElement.dataset.drawn;
  addEventListener("resize", note, listen);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", note, listen);
}

async function drawnRightAfter(page: Page, change: () => Promise<void>): Promise<number> {
  await page.evaluate(noteDrawnAtNextChange);
  await change();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-drawn");
  return Number(await html.getAttribute("data-drawn"));
}

async function drag(page: Page, from: number, to: number): Promise<number[]> {
  if (from <= to) return [];
  const width = from - 20;
  const left = await drawnRightAfter(page, async () =>
    page.setViewportSize({ width, height: 720 }),
  );
  await page.waitForTimeout(60);
  return [left, await drawn(page), ...(await drag(page, width, to))];
}

function feedWidth(el: Element): number {
  return el.clientWidth;
}

function reading(): [row: string, top: number] {
  const view = document.querySelector("[data-roll-scroll]")?.getBoundingClientRect().top ?? 0;
  const row = [...document.querySelectorAll('[role="treeitem"]')].find(
    (item) => item.getBoundingClientRect().bottom > view + 1,
  );
  const top = (row?.getBoundingClientRect().top ?? 0) - view;
  return [row?.textContent.split(".")[0] ?? "", Math.round(top)];
}

function fromNewest(): number {
  const el = document.querySelector("[data-roll-scroll]");
  return el ? Math.round(el.scrollHeight - el.scrollTop - el.clientHeight) : Number.NaN;
}

async function scrollLog(page: Page, part: number): Promise<void> {
  await page.locator("[data-roll-scroll]").evaluate((el, at) => {
    el.scrollTo({ top: at * el.scrollHeight, behavior: "instant" });
  }, part);
}

test("a narrower window only lays out the rolls near the view, then draws the rest again", async ({
  page,
}) => {
  await openDrawn(page);
  expect(await drawnRightAfter(page, async () => page.setViewportSize(NARROWER))).toBeLessThan(100);
  await expectAllDrawn(page);
  expect(await page.evaluate("window.find('roll 3.', false, false, true)")).toBe(true);
  const again = await drawnRightAfter(page, async () =>
    page.setViewportSize({ width: 860, height: 720 }),
  );
  expect(again).toBeLessThan(100);
  await expectAllDrawn(page);
});

test.describe("what lets far rolls go", () => {
  for (const [from, to] of [
    ["light", "dark"],
    ["dark", "light"],
  ] as const) {
    test(`changing from ${from} to ${to} does the same`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: from });
      await openDrawn(page);
      const left = await drawnRightAfter(page, async () => page.emulateMedia({ colorScheme: to }));
      expect(left).toBeLessThan(100);
      await expectAllDrawn(page);
    });
  }

  for (const [change, viewport] of [
    ["a shorter window", { width: 1280, height: 510 }],
    ["a window still wide enough for the feed's full width", { width: 1204, height: 720 }],
  ] as const) {
    test(`${change} can't alter the feed's rows, so they stay drawn`, async ({ page }) => {
      await openDrawn(page);
      expect(await drawnRightAfter(page, async () => page.setViewportSize(viewport))).toBe(
        COUNT - 1,
      );
      expect(await page.locator("[data-roll-scroll]").evaluate(feedWidth)).toBe(416);
    });
  }
});

test("printing draws every row, as before", async ({ page }) => {
  await openDrawn(page);
  await page.setViewportSize(NARROWER);
  await expectAllDrawn(page);
  await page.waitForTimeout(700);
  await page.emulateMedia({ media: "print" });
  expect(await drawn(page)).toBe(COUNT - 1);
});

test("nothing is drawn again until a window drag ends", async ({ page }) => {
  await openDrawn(page);
  await page.setViewportSize({ width: 1200, height: 720 });
  const counts = await drag(page, 1200, 1000);
  expect(counts).toHaveLength(20);
  expect(Math.max(...counts)).toBeLessThan(100);
  await expectAllDrawn(page);
});

test("a window put back to its old width before things settle keeps its rows", async ({ page }) => {
  await openDrawn(page);
  await page.setViewportSize(NARROWER);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expectAllDrawn(page);
  await page.waitForTimeout(700);
  expect(await drawn(page)).toBe(COUNT - 1);
});

test("a far row keeps focus and its text through a change", async ({ page }) => {
  await openDrawn(page);
  await page.getByLabel("Formula").press("Escape");
  await page.keyboard.press("Home");
  await expect(rows(page).first()).toBeFocused();
  await scrollLog(page, 1);
  await page.setViewportSize(NARROWER);
  await expect(rows(page).first()).toBeFocused();
  const text = rows(page).first().locator(".log-row > :first-child");
  expect(await text.evaluate((el) => el.checkVisibility({ contentVisibilityAuto: true }))).toBe(
    true,
  );
  await expectAllDrawn(page);
  await expect(rows(page).first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(rows(page).nth(1)).toBeFocused();
  await expect(rows(page).nth(1)).toBeInViewport();
});

test("a roll made during a window drag is shown, saved and drawn with the rest", async ({
  page,
}) => {
  await openDrawn(page, "d20", 300);
  await page.setViewportSize(NARROWER);
  await rollOnce(page, "d6");
  await page.setViewportSize({ width: 880, height: 720 });
  await expect(rows(page)).toHaveCount(301);
  await expect(rows(page).last()).toContainText("d6");
  await expect(rows(page).nth(-2).locator(".log-row")).toBeInViewport({ ratio: 1 });
  await expectAllDrawn(page, 301);
  expect(await page.evaluate(fromNewest)).toBeLessThanOrEqual(1);
  await expect.poll(async () => stored(page, "rollLog")).toHaveLength(301);
});

test("a browser that can't draw while idle, like Safari, keeps every row drawn", async ({
  page,
}) => {
  await likeSafari(page);
  await openDrawn(page);
  expect(await drawnRightAfter(page, async () => page.setViewportSize(NARROWER))).toBe(COUNT - 1);
  expect(await drawnRightAfter(page, async () => page.emulateMedia({ colorScheme: "dark" }))).toBe(
    COUNT - 1,
  );
  expect(await page.evaluate("document.adoptedStyleSheets.length")).toBe(0);
});

test("a browser that never finds a quiet moment still draws every row", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(globalThis, {
      requestIdleCallback: (run: () => void, { timeout = 1e9 }: IdleRequestOptions = {}) =>
        setTimeout(run, timeout),
      cancelIdleCallback: clearTimeout,
    });
  });
  await openDrawn(page, "d20", 25);
  await page.setViewportSize(NARROWER);
  await expect.poll(async () => drawn(page)).toBeLessThan(24);
  await expectAllDrawn(page, 25);
});

test.describe("turning a phone", () => {
  test.use({ viewport: UPRIGHT, hasTouch: true, isMobile: true });

  for (const [place, part] of [
    ["at the very top", 0],
    ["part way", 0.4],
  ] as const) {
    test(`keeps what is being read in place ${place}`, async ({ page }) => {
      await openDrawn(page, "6x 4d6dl1", 120);
      await scrollLog(page, part);
      const before = await page.evaluate(reading);
      expect(await drawnRightAfter(page, async () => page.setViewportSize(SIDEWAYS))).toBeLessThan(
        60,
      );
      expect(await page.evaluate(reading)).toStrictEqual(before);
      await expectAllDrawn(page, 120);
      expect(await page.evaluate(reading)).toStrictEqual(before);
      expect(await drawnRightAfter(page, async () => page.setViewportSize(UPRIGHT))).toBeLessThan(
        60,
      );
      expect(await page.evaluate(reading)).toStrictEqual(before);
      await expectAllDrawn(page, 120);
      expect(await page.evaluate(reading)).toStrictEqual(before);
    });
  }

  test("stays at the newest roll", async ({ page }) => {
    await openDrawn(page, "6x 4d6dl1", 120);
    await page.setViewportSize(SIDEWAYS);
    await expect.poll(async () => page.evaluate(fromNewest)).toBeLessThanOrEqual(1);
    await expectAllDrawn(page, 120);
    expect(await page.evaluate(fromNewest)).toBeLessThanOrEqual(1);
    await page.setViewportSize(UPRIGHT);
    await expect.poll(async () => page.evaluate(fromNewest)).toBeLessThanOrEqual(1);
    await expectAllDrawn(page, 120);
    expect(await page.evaluate(fromNewest)).toBeLessThanOrEqual(1);
    await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
  });

  test("works behind a dialog, and the log is whole once it closes", async ({ page }) => {
    await openDrawn(page);
    await page.getByRole("button", { name: /^Settings/u }).tap();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(await drawnRightAfter(page, async () => page.setViewportSize(SIDEWAYS))).toBeLessThan(
      100,
    );
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expectAllDrawn(page);
    await expect(log(page)).toBeVisible();
    await expect(rows(page).nth(-2)).toBeInViewport();
  });
});

test("a log with no height for a moment, as mid-turn, isn't taken as leaving the newest roll", async ({
  page,
}) => {
  await openDrawn(page);
  const height = await page.locator("[data-roll-scroll]").evaluate(async (el) => {
    el.style.cssText = "flex: none; height: 0; padding: 0";
    const squashed = el.clientHeight;
    el.dispatchEvent(new Event("scroll"));
    el.style.cssText = "";
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        resolve();
      });
    });
    return squashed;
  });
  expect(height).toBe(0);
  await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
});

test("a phone turned as the app opens ends at the newest roll", async ({ page }) => {
  await page.setViewportSize(UPRIGHT);
  await openSeeded(page, { rollLog: savedRolls("d20") }, `roll ${COUNT}.`);
  await page.setViewportSize(SIDEWAYS);
  await expectWholeLog(page);
  await expectAllDrawn(page);
  expect(await page.evaluate(fromNewest)).toBeLessThanOrEqual(1);
});
