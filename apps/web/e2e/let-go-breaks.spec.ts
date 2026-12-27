import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { dialog, expectUncovered, logArea } from "./covered-log";
import { COUNT, expectWholeLog, savedRolls, spokenRows } from "./part-log";
import { openSeeded } from "./seed";

const NARROWER = { width: 900, height: 720 };
const SIDEWAYS = { width: 844, height: 390 };
const UPRIGHT = { width: 390, height: 844 };
const SETTLED = { timeout: 15_000 };
const WAITING = "[data-draw-when-idle] .log-row:not([data-drawn])";

async function expectAllDrawn(page: Page): Promise<void> {
  await expect(page.locator(WAITING)).toHaveCount(0, SETTLED);
}

async function openDrawn(page: Page): Promise<void> {
  await openSeeded(page, { rollLog: savedRolls("d20") }, `roll ${COUNT}.`);
  await expectWholeLog(page);
  await expectAllDrawn(page);
}

function watchPieces(): void {
  const sizes: number[] = [];
  new MutationObserver((changes) => {
    const drawn = changes.filter(
      ({ target }) => target instanceof Element && target.matches("[data-drawn]"),
    );
    if (drawn.length > 0) sizes.push(drawn.length);
    document.documentElement.dataset.pieces = JSON.stringify(sizes);
  }).observe(document.body, { subtree: true, attributeFilter: ["data-drawn"] });
}

async function pieces(page: Page): Promise<number[]> {
  const sizes: unknown = JSON.parse(
    (await page.locator("html").getAttribute("data-pieces")) ?? "[]",
  );
  return Array.isArray(sizes) ? sizes.map(Number) : [];
}

function makeLayoutSlow(): void {
  const measure = Reflect.get(Element.prototype, "getBoundingClientRect");
  Element.prototype.getBoundingClientRect = new Proxy(measure, {
    apply: (native, el: Element) => {
      const end = performance.now() + (el.matches(".log-row") ? 40 : 0);
      while (performance.now() < end);
      return Reflect.apply(native, el, []);
    },
  });
}

async function keepBusy(type: string): Promise<{ left: number; drawn: number }> {
  const log = document.querySelector("[data-draw-when-idle]");
  const waiting = () => log?.querySelectorAll(".log-row:not([data-drawn])").length ?? 0;
  const act = () => log?.dispatchEvent(new Event(type, { bubbles: true }));
  return new Promise((resolve) => {
    let left = 0;
    let end = Number.POSITIVE_INFINITY;
    const timer = setInterval(() => {
      if (left === 0 && (waiting() === 0 || waiting() > 480)) return;
      act();
      if (left === 0) {
        left = waiting();
        end = performance.now() + 1000;
      }
      if (performance.now() < end) return;
      clearInterval(timer);
      resolve({ left, drawn: left - waiting() });
    }, 5);
  });
}

test.describe("while someone is busy", () => {
  for (const type of ["pointerdown", "touchmove", "wheel", "keydown"]) {
    test(`far rolls wait while there is ${type} input, then carry on`, async ({ page }) => {
      await openDrawn(page);
      await page.setViewportSize(NARROWER);
      const { left, drawn } = await page.evaluate(keepBusy, type);
      expect(left).toBeGreaterThan(0);
      expect(drawn).toBe(0);
      await expectAllDrawn(page);
    });
  }
});

test("far rolls are drawn at most 20 at a time", async ({ page }) => {
  await openDrawn(page);
  await page.evaluate(watchPieces);
  await page.setViewportSize(NARROWER);
  await expect.poll(async () => pieces(page), SETTLED).not.toHaveLength(0);
  await expectAllDrawn(page);
  const sizes = await pieces(page);
  expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(COUNT - 1);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(20);
});

test("a slow device draws fewer at a time", async ({ page }) => {
  await openDrawn(page);
  await page.evaluate(makeLayoutSlow);
  await page.evaluate(watchPieces);
  await page.setViewportSize(NARROWER);
  const later = async () => {
    const sizes = await pieces(page);
    return sizes.slice(6, 10);
  };
  await expect.poll(later).toStrictEqual([1, 1, 1, 1]);
});

test("the feed is only as wide as it gets from the width the code expects", async ({ page }) => {
  await openDrawn(page);
  const feed = page.locator("[data-roll-scroll]");
  await page.setViewportSize({ width: 1204, height: 720 });
  await expect(feed).toHaveJSProperty("clientWidth", 416);
  await page.setViewportSize({ width: 1200, height: 720 });
  await expect(feed).not.toHaveJSProperty("clientWidth", 416);
  await page.setViewportSize({ width: 1900, height: 720 });
  await expect(feed).toHaveJSProperty("clientWidth", 416);
});

async function openSettings(page: Page): Promise<void> {
  await page.getByRole("button", { name: /^Settings/u }).tap();
  await expect(dialog(page)).toBeVisible();
}

async function expectWholeAndRead(page: Page): Promise<void> {
  await expectUncovered(page);
  await expectAllDrawn(page);
  await expect(async () => {
    const spoken = await spokenRows(page);
    expect(spoken).toHaveLength(COUNT);
    expect(spoken.filter((name) => !/^roll \d+\. .*total 1$/u.test(name))).toStrictEqual([]);
  }).toPass(SETTLED);
}

test.describe("on a phone", () => {
  test.use({ viewport: UPRIGHT, hasTouch: true, isMobile: true });

  test("a dialog opened just after a turn leaves the log whole and readable", async ({ page }) => {
    await openDrawn(page);
    await page.setViewportSize(SIDEWAYS);
    await openSettings(page);
    await expect(logArea(page)).toHaveAttribute("aria-hidden", "true");
    await expectAllDrawn(page);
    await page.keyboard.press("Escape");
    await expectWholeAndRead(page);
  });

  test("a turn behind a dialog that closes at once does too", async ({ page }) => {
    await openDrawn(page);
    await openSettings(page);
    await page.setViewportSize(SIDEWAYS);
    await page.keyboard.press("Escape");
    await expectWholeAndRead(page);
  });

  test("a change of height alone, like an on-screen keyboard, keeps every row", async ({
    page,
  }) => {
    await openDrawn(page);
    await page.evaluate(watchPieces);
    await page.setViewportSize({ width: 390, height: 500 });
    await page.waitForTimeout(700);
    await expect(page.locator(WAITING)).toHaveCount(0);
    expect(await pieces(page)).toStrictEqual([]);
  });
});
