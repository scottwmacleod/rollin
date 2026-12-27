import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { roll } from "@rollin/engine";

import { expectNoPageScroll, log } from "./layout";
import { likeSafari, spokenRows } from "./part-log";
import { openSeeded } from "./seed";

const COUNT = 500;
const TALL = "5x 40d6";
const TALL_COUNT = 60;

const rows = (page: Page) => log(page).getByRole("treeitem");
const row = (page: Page, n: number) => rows(page).nth(n - 1);
const newer = (page: Page) => page.getByRole("button", { name: "Jump to newest" });

async function openLog(page: Page, formula: string, count: number) {
  const report = roll(formula, () => 1);
  const rollLog = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    input: `roll ${i + 1}.`,
    report,
  }));
  await openSeeded(page, { rollLog }, `roll ${count}.`);
  await expect(rows(page)).toHaveCount(count);
}

async function holdIdleWork(page: Page) {
  await page.addInitScript(() => {
    const waiting = new Map<number, IdleRequestCallback>();
    let id = 0;
    Object.assign(globalThis, {
      requestIdleCallback: (run: IdleRequestCallback) => {
        id += 1;
        waiting.set(id, run);
        return id;
      },
      cancelIdleCallback: (held: number) => waiting.delete(held),
    });
    addEventListener("run-idle-work", () => {
      const runs = [...waiting.values()];
      waiting.clear();
      for (const run of runs) run({ didTimeout: false, timeRemaining: () => 50 });
    });
  });
}

function drawnRows() {
  return [...document.querySelectorAll(".log-row > :first-child")].filter((el) =>
    el.checkVisibility({ contentVisibilityAuto: true }),
  ).length;
}

function holdsSelection(el: Element) {
  return el.contains(document.getSelection()?.anchorNode ?? null);
}

function fadeSize(el: Element) {
  return getComputedStyle(el).getPropertyValue("--fade-bottom");
}

function rulesByPosition(): string[] {
  const position = /:(?:first|last|only|nth|empty|has\()|[+~]/u;
  const found: string[] = [];
  const sheets = [...document.styleSheets, ...document.adoptedStyleSheets];
  const lists = sheets.map((sheet) => sheet.cssRules);
  for (const rules of lists) {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule && position.test(rule.selectorText)) {
        found.push(rule.selectorText);
      }
      if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList) lists.push(rule.cssRules);
    }
  }
  return found;
}

function belowView() {
  const el = document.querySelector("[data-roll-scroll]");
  return el ? Math.round(el.scrollHeight - el.scrollTop - el.clientHeight) : Number.NaN;
}

async function watchOneRow({ times, by, fill }: { times: number; by: number; fill: boolean }) {
  const el = document.querySelector("[data-roll-scroll]");
  const all = [...document.querySelectorAll('[role="treeitem"]')];
  const moves: number[] = [];
  const watch = (left: number, done: () => void) => {
    const middle = (el?.getBoundingClientRect().top ?? 0) + (el?.clientHeight ?? 0) / 2;
    const reading = all.find((item) => item.getBoundingClientRect().bottom > middle);
    const top = () => reading?.getBoundingClientRect().top ?? 0;
    const before = top();
    el?.scrollBy({ top: -by, behavior: "instant" });
    if (fill) dispatchEvent(new Event("run-idle-work"));
    setTimeout(() => {
      moves.push(Math.round(top() - before));
      if (left > 1) watch(left - 1, done);
      else done();
    }, 60);
  };
  await new Promise<void>((resolve) => {
    watch(times, resolve);
  });
  return [...new Set(moves)];
}

test("a full log opens with every row in the page and only the newest drawn", async ({ page }) => {
  await holdIdleWork(page);
  await openLog(page, "d20", COUNT);
  await expect(row(page, COUNT)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(drawnRows)).toBeLessThan(100);
  await expect(row(page, 1)).toHaveAttribute("aria-posinset", "1");
  await expect(row(page, 1)).toHaveAttribute("aria-setsize", String(COUNT));
  expect(await page.evaluate("window.find('roll 3.', false, false, true)")).toBe(true);
  const found = await row(page, 3).evaluate(holdsSelection);
  expect(found).toBe(true);
});

test("a full log draws its other rows by itself, so a screen reader has them all", async ({
  page,
}) => {
  await openLog(page, "d20", COUNT);
  await expect(page.locator(".log-row:not([data-drawn])")).toHaveCount(0);
  const spoken = await spokenRows(page);
  expect(spoken).toHaveLength(COUNT);
  expect(spoken.filter((name) => !/^roll \d+\. .*total 1$/u.test(name))).toStrictEqual([]);
  expect(await page.evaluate(belowView)).toBeLessThanOrEqual(1);
  await expect(newer(page)).toHaveCount(0);
});

test("a browser that can't draw while idle, like Safari, draws every row and rolls", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(globalThis, "requestIdleCallback");
    Reflect.deleteProperty(globalThis, "cancelIdleCallback");
  });
  await openLog(page, "d20", COUNT);
  expect(await page.evaluate("'requestIdleCallback' in window")).toBe(false);
  expect(await page.evaluate(drawnRows)).toBe(COUNT - 1);
  await page.getByLabel("Formula").fill("d6");
  await page.getByLabel("Formula").press("Enter");
  await expect(rows(page).last()).toContainText("d6");
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await expectNoPageScroll(page);
});

test("a row that takes focus is drawn at once, however far away it was", async ({ page }) => {
  await holdIdleWork(page);
  await openLog(page, "d20", COUNT);
  const drawn = await row(page, 1).evaluate((el) => {
    const inner = el.querySelector(".log-row")?.firstElementChild;
    const visible = () => inner?.checkVisibility({ contentVisibilityAuto: true });
    const before = visible();
    el.focus();
    return [before, visible()];
  });
  expect(drawn).toStrictEqual([false, true]);
});

test.describe("rows taller than guessed never move what is being read", () => {
  test.beforeEach(async ({ page }) => {
    await holdIdleWork(page);
    await openLog(page, TALL, TALL_COUNT);
    await expect(async () => {
      expect(await page.evaluate(belowView)).toBeLessThanOrEqual(1);
    }).toPass();
  });

  test("scrolling up to rows that aren't drawn", async ({ page }) => {
    const moves = await page.evaluate(watchOneRow, { times: 30, by: 200, fill: false });
    expect(moves).toStrictEqual([200]);
  });

  test("scrolling up while the rest are drawn", async ({ page }) => {
    const moves = await page.evaluate(watchOneRow, { times: 30, by: 200, fill: true });
    expect(moves).toStrictEqual([200]);
  });
});

test("the keyboard reaches both ends of a log of tall rows", async ({ page }) => {
  await holdIdleWork(page);
  await openLog(page, TALL, TALL_COUNT);
  await page.getByLabel("Formula").press("Escape");
  await expect(row(page, TALL_COUNT)).toBeFocused();
  await expect(row(page, TALL_COUNT)).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ArrowUp");
  await expect(row(page, TALL_COUNT - 1)).toBeFocused();
  await expect(row(page, TALL_COUNT - 1)).toBeInViewport();
  await page.keyboard.press("Home");
  await expect(row(page, 1)).toBeFocused();
  await expect(row(page, 1)).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Formula")).toBeFocused();
});

test("every row but the focused one is drawn on its own, so a roll leaves the rest alone", async ({
  page,
}) => {
  await openLog(page, "d20", 3);
  await page.getByLabel("Formula").press("Escape");
  await expect(row(page, 3)).toBeFocused();
  await expect(row(page, 3)).toHaveCSS("contain", "none");
  await expect(row(page, 1)).toHaveCSS("contain", "paint");
  await expect(row(page, 2)).toHaveCSS("contain", "paint");
});

test("a log of big repeats stops drawing unasked at 1,000 lines", async ({ page }) => {
  await openLog(page, "100x d6", 14);
  await expect(page.locator(".log-row[data-drawn]")).toHaveCount(10);
  await expect(newer(page)).toHaveCount(0);
});

test("a new roll on a full log takes the big spot, and the one before it joins the feed", async ({
  page,
}) => {
  await holdIdleWork(page);
  await openLog(page, "d20", COUNT);
  await page.getByLabel("Formula").fill("d6");
  await page.getByLabel("Formula").press("Enter");
  await expect(rows(page).last()).toContainText("d6");
  await expect(rows(page)).toHaveCount(COUNT);
  await expect(rows(page).last().locator(".log-row")).toHaveCount(0);
  await expect(rows(page).last().locator(".roll-arrive")).toBeVisible();
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await expect(row(page, COUNT - 1).locator(".log-row")).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(belowView)).toBeLessThanOrEqual(1);
});

test("the fade at the log's edges doesn't reach its rows, so scrolling never restyles them", async ({
  page,
}) => {
  await openLog(page, "d20", COUNT);
  await log(page).evaluate((el) => {
    el.querySelector("[data-roll-scroll]")?.scrollBy({ top: -300, behavior: "instant" });
  });
  const scroller = page.locator("[data-roll-scroll]");
  await expect(scroller).toHaveAttribute("data-edge-bottom");
  expect(await scroller.evaluate(fadeSize)).toBe("16px");
  expect(await row(page, 1).evaluate(fadeSize)).toBe("0px");
});

test("no style rule depends on where an element sits, except the line between rolls", async ({
  page,
}) => {
  await openLog(page, "d20", 3);
  expect(await page.evaluate(rulesByPosition)).toStrictEqual([".roll-log-item:not(:last-child)"]);
  await expect(row(page, 1)).toHaveCSS("border-bottom", /^1px dashed/u);
  await expect(row(page, 2)).toHaveCSS("border-bottom-width", "0px");
});

test("a browser like Safari lays each roll out on its own, so a tap leaves the rest alone", async ({
  page,
}) => {
  await likeSafari(page);
  await openLog(page, "d20", 3);
  const contents = rows(page).locator(".log-row");
  await expect(contents).toHaveCount(2);
  await expect(contents.first()).toHaveCSS("contain", "layout style");
  await expect(contents.last()).toHaveCSS("contain", "layout style");
});

test.describe("a roll too long for the screen", () => {
  test.use({ viewport: { width: 400, height: 800 } });

  test("wraps, so all of it can be read", async ({ page }) => {
    await openLog(page, Array.from({ length: 13 }, () => "1d20").join("+"), 3);
    await page.getByLabel("Formula").fill("d6");
    await page.getByLabel("Formula").press("Enter");
    await page.getByLabel("Formula").fill(Array.from({ length: 13 }, () => "1d20").join("+"));
    await page.getByLabel("Formula").press("Enter");
    await page.getByLabel("Formula").fill("d6");
    await page.getByLabel("Formula").press("Enter");
    await expect(rows(page)).toHaveCount(6);
    const pastTheEdge = await log(page)
      .locator(".roll-log-item")
      .locator("span")
      .evaluateAll(
        (spans) => spans.filter((s) => s.getBoundingClientRect().right > innerWidth).length,
      );
    expect(pastTheEdge).toBe(0);
    const sideways = await page
      .locator("[data-roll-scroll]")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(sideways).toBe(0);
    await expectNoPageScroll(page);
  });
});
