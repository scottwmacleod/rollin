import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { roll } from "@rollin/engine";

import { rollOnce, stored } from "./helpers";
import { log } from "./layout";
import { openSeeded } from "./seed";
import { openUnloaded } from "./unloaded";

const COUNT = 500;
const AT_FIRST = 40;

const rows = (page: Page) => log(page).getByRole("treeitem");

function savedRolls(formula: string, count = COUNT) {
  const report = roll(formula, () => 1);
  return Array.from({ length: count }, (_, i) => ({ id: i + 1, input: `roll ${i + 1}.`, report }));
}

async function holdOlderRows(page: Page): Promise<() => Promise<void>> {
  await page.addInitScript(() => {
    const native = requestAnimationFrame.bind(globalThis);
    const waiting = new Map<number, FrameRequestCallback>();
    let id = 1_000_000;
    let held = true;
    globalThis.requestAnimationFrame = (run) => {
      if (!held) return native(run);
      id += 1;
      waiting.set(id, run);
      return id;
    };
    const cancel = cancelAnimationFrame.bind(globalThis);
    globalThis.cancelAnimationFrame = (frame) => {
      if (!waiting.delete(frame)) cancel(frame);
    };
    addEventListener("add-older-rows", () => {
      held = false;
      for (const run of waiting.values()) native(run);
      waiting.clear();
    });
  });
  return async () => {
    await page.evaluate(() => dispatchEvent(new Event("add-older-rows")));
  };
}

async function likeSafari(page: Page) {
  await page.addInitScript(() => {
    Reflect.deleteProperty(globalThis, "requestIdleCallback");
    Reflect.deleteProperty(globalThis, "cancelIdleCallback");
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (...query: [string, string?]) =>
      !query.join(":").includes("overflow-anchor") &&
      (query[1] === undefined ? supports(query[0]) : supports(query[0], query[1]));
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "* { overflow-anchor: none !important; }";
      document.head.append(style);
    });
  });
}

async function openPartLog(page: Page, formula = "d20"): Promise<() => Promise<void>> {
  const addOlder = await holdOlderRows(page);
  await openSeeded(page, { rollLog: savedRolls(formula) }, `roll ${COUNT}.`);
  await expect(log(page)).toHaveAttribute("aria-busy", "true");
  return addOlder;
}

async function expectWholeLog(page: Page, count = COUNT) {
  await expect(rows(page)).toHaveCount(count);
  await expect(log(page)).toHaveAttribute("aria-busy", "false");
  await expect(rows(page).first()).toHaveAttribute("aria-posinset", "1");
  await expect(rows(page).last()).toHaveAttribute("aria-posinset", String(count));
  await expect(rows(page).first()).toHaveAttribute("aria-setsize", String(count));
}

async function savedInputs(page: Page): Promise<unknown[]> {
  const saved = await stored(page, "rollLog");
  if (!Array.isArray(saved)) return [];
  return saved.map((entry: { input: string }) => entry.input);
}

async function shownInputs(page: Page): Promise<string[]> {
  return log(page).evaluate((tree) =>
    [...tree.children].map(
      (row) => row.querySelector(".log-row > *, .roll-arrive > *")?.textContent ?? "",
    ),
  );
}

async function watchRow({ at, input }: { at: number; input: string }): Promise<number[]> {
  const el = document.querySelector("[data-roll-scroll]");
  const reading = [...document.querySelectorAll('[role="treeitem"]')].find((row) =>
    row.textContent.startsWith(`${input} `),
  );
  if (!el || !reading) return [];
  const top = () => reading.getBoundingClientRect().top;
  el.scrollTo({ top: at, behavior: "instant" });
  await new Promise((resolve) => {
    setTimeout(resolve, 50);
  });
  const start = top();
  const oldest = document.querySelector('[role="treeitem"]');
  const moves = new Set<number>();
  dispatchEvent(new Event("add-older-rows"));
  await new Promise<void>((resolve) => {
    let left = 20;
    const watch = setInterval(() => {
      moves.add(Math.round(top() - start));
      if (oldest?.previousElementSibling) left -= 1;
      if (left > 0) return;
      clearInterval(watch);
      resolve();
    }, 16);
  });
  return [...moves];
}

test("a full log opens on its newest rolls, then the older ones join above", async ({ page }) => {
  const addOlder = await openPartLog(page);
  await expect(rows(page)).toHaveCount(AT_FIRST);
  await expect(page.getByRole("button", { name: "New preset" })).toBeVisible();
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await addOlder();
  await expectWholeLog(page);
  await expect(rows(page).last()).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
  await expect(page.locator(".roll-arrive")).toHaveCount(0);
  await expect(page.locator(".log-row:not([data-drawn])")).toHaveCount(0);
});

test("a log of big repeats is added in parts, and all of it arrives", async ({ page }) => {
  await openSeeded(page, { rollLog: savedRolls("100x d6", 80) }, "roll 80.");
  await expectWholeLog(page, 80);
  await expect(rows(page).last().locator(".log-row > :last-child")).toBeInViewport();
});

for (const browser of ["Chromium", "a browser like Safari"]) {
  test.describe(`older rows never move what is being read, in ${browser}`, () => {
    test.beforeEach(async ({ page }) => {
      if (browser !== "Chromium") await likeSafari(page);
    });

    for (const [place, at] of [
      ["part way up", 300],
      ["at the very top", 0],
      ["one pixel from the top", 1],
    ] as const) {
      test(place, async ({ page }) => {
        await openPartLog(page, "3x 40d6");
        const input = `roll ${COUNT - Math.ceil(AT_FIRST / 3) + 1}.`;
        await expect(rows(page).first()).toContainText(input);
        expect(await page.evaluate(watchRow, { at, input })).toStrictEqual([0]);
        await expectWholeLog(page);
        await expect(page.getByRole("button", { name: "Jump to newest" })).toBeVisible();
      });
    }

    test("at the newest roll", async ({ page }) => {
      await openPartLog(page, "3x 40d6");
      expect(await page.evaluate(watchRow, { at: 1e6, input: `roll ${COUNT}.` })).toStrictEqual([
        0,
      ]);
      await expectWholeLog(page);
      await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
    });
  });
}

test("a roll made while older rows are on their way is shown once and saved after the rest", async ({
  page,
}) => {
  const addOlder = await openPartLog(page);
  await rollOnce(page, "d6");
  await expect(rows(page)).toHaveCount(AT_FIRST + 1);
  await expect(rows(page).last()).toContainText("d6");
  await addOlder();
  await expectWholeLog(page);
  const all = [...savedRolls("d20").map((entry) => entry.input), "d6"].slice(1);
  expect(await shownInputs(page)).toStrictEqual(all);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
  await expect(page.locator(".roll-arrive")).toHaveCount(1);
  await expect(rows(page).last().locator(".roll-arrive")).toBeAttached();
});

test("a page closed before the older rows arrive keeps every roll", async ({ page }) => {
  await openPartLog(page);
  await rollOnce(page, "d6");
  await expect(rows(page).last()).toContainText("d6");
  await page.goto("/blank-page-for-seeding");
  const all = [...savedRolls("d20").map((entry) => entry.input), "d6"].slice(1);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});

test("clearing before the older rows arrive clears them too, and Undo brings all back", async ({
  page,
}) => {
  const addOlder = await openPartLog(page);
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  await expect.poll(async () => stored(page, "rollLog")).toBeUndefined();
  await page.getByRole("button", { name: "Undo" }).click();
  await addOlder();
  await expectWholeLog(page);
  const all = savedRolls("d20").map((entry) => entry.input);
  expect(await shownInputs(page)).toStrictEqual(all);
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});

test("another tab's rolls and clearing reach a log that is still filling", async ({
  context,
  page,
}) => {
  const addOlder = await openPartLog(page);
  const other = await context.newPage();
  await other.goto("/");
  await expect(rows(other)).toHaveCount(COUNT);
  await rollOnce(other, "d8");
  await expect(rows(page).last()).toContainText("d8");
  await expect(rows(page)).toHaveCount(AT_FIRST + 1);
  await other.getByRole("button", { name: "Roll log menu" }).click();
  await other.getByRole("menuitem", { name: "Clear roll log" }).click();
  await other.getByRole("button", { name: "Yes, clear" }).click();
  await expect(page.getByText("Rolls will appear here.")).toBeVisible();
  await rollOnce(page, "d6");
  await addOlder();
  await expectWholeLog(page, 1);
});

test("Escape goes to the oldest roll even while older rows are on their way", async ({ page }) => {
  await openPartLog(page);
  await page.getByLabel("Formula").press("Escape");
  await expectWholeLog(page);
  await expect(rows(page).first()).toBeFocused();
  await expect(rows(page).first()).toBeInViewport();
  await page.keyboard.press("ArrowDown");
  await expect(rows(page).nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(rows(page).last()).toBeFocused();
});

test("focus landing on a row brings in every older one, so Home and Up are right", async ({
  page,
}) => {
  await openPartLog(page);
  await rows(page).first().click();
  await expectWholeLog(page);
  await expect(rows(page).nth(COUNT - AT_FIRST)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(rows(page).nth(COUNT - AT_FIRST - 1)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(rows(page).first()).toBeFocused();
});

test("nobody is told the log is empty before it has been read", async ({ page }) => {
  const rollLog = savedRolls("d20", 3);
  await openSeeded(page, { rollLog }, "roll 3.");
  const finishLoading = await openUnloaded(page);
  await expect(page.getByLabel("Formula")).toBeVisible();
  await expect(page.getByText("Rolls will appear here.")).toBeHidden();
  await expect(page.getByRole("button", { name: "Roll 1d20+5" })).toHaveCount(0);
  await rollOnce(page, "d6");
  await expect(rows(page)).toHaveCount(1);
  await finishLoading();
  await expect(rows(page)).toHaveCount(4);
  await expect(page.locator(".roll-arrive")).toHaveCount(0);
  const all = [...rollLog.map((entry) => entry.input), "d6"];
  await expect.poll(async () => savedInputs(page)).toStrictEqual(all);
});
