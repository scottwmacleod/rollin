import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { roll } from "@rollin/engine";

import { expectClean } from "./axe";
import { log } from "./layout";

const COUNT = 500;

const rows = (page: Page) => log(page).getByRole("treeitem");
const row = (page: Page, n: number) =>
  rows(page).filter({ hasText: new RegExp(`^roll ${n} `, "u") });

async function seedLog(page: Page, formula = "d20") {
  const report = roll(formula, () => 1);
  const entries = Array.from({ length: COUNT }, (_, i) => ({
    id: i + 1,
    input: `roll ${i + 1}`,
    report,
  }));
  await page.goto("/");
  await page.getByLabel("Formula").fill("d20");
  await page.getByLabel("Formula").press("Enter");
  await expect(rows(page)).toHaveCount(1);
  await page.evaluate(async (saved) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("rollin");
      open.addEventListener("error", () => {
        reject(new Error("seeding the log failed"));
      });
      open.addEventListener("success", () => {
        const tx = open.result.transaction("kv", "readwrite");
        tx.objectStore("kv").put(saved, "rollLog");
        tx.addEventListener("complete", () => {
          open.result.close();
          resolve();
        });
      });
    });
  }, entries);
}

async function holdIdleWork(page: Page) {
  await page.addInitScript(() => {
    const waiting = new Map<number, IdleRequestCallback>();
    let next = 1;
    Object.assign(globalThis, {
      requestIdleCallback: (run: IdleRequestCallback) => {
        next += 1;
        waiting.set(next, run);
        return next;
      },
      cancelIdleCallback: (id: number) => waiting.delete(id),
    });
    addEventListener("run-idle-work", () => {
      const runs = [...waiting.values()];
      waiting.clear();
      for (const run of runs) run({ didTimeout: false, timeRemaining: () => 50 });
    });
  });
}

async function drawMore(page: Page) {
  const count = await rows(page).count();
  await page.evaluate(() => dispatchEvent(new Event("run-idle-work")));
  await expect(rows(page)).not.toHaveCount(count);
}

async function drawAll(page: Page, afterEach: () => Promise<void>) {
  await drawMore(page);
  await afterEach();
  if ((await rows(page).count()) < COUNT) await drawAll(page, afterEach);
}

async function topOf(target: Locator) {
  const top = await target.evaluate((el) => el.getBoundingClientRect().top);
  return top;
}

test("a full log opens on its newest rows, then draws the rest by itself", async ({ page }) => {
  await seedLog(page);
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const count = document.querySelectorAll('[role="treeitem"]').length;
      document.documentElement.dataset.seen += `,${count}`;
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(row(page, COUNT)).toBeInViewport();
  await expect(rows(page)).toHaveCount(COUNT);
  await expect(page.locator("html")).toHaveAttribute("data-seen", /^[^1-9]*,40,/u);
  await expect(row(page, COUNT)).toBeInViewport();
  await expect(rows(page).first()).toHaveAttribute("aria-posinset", "1");
  await expect(rows(page).first()).toHaveAttribute("aria-setsize", String(COUNT));
  await expect(page.getByRole("button", { name: "Jump to newest" })).toHaveCount(0);
});

test("rows added above never move what is being read", async ({ page }) => {
  await seedLog(page);
  await holdIdleWork(page);
  await page.reload();
  const target = row(page, COUNT - 20);
  await target.evaluate((el) => {
    el.scrollIntoView({ block: "center" });
  });
  await expect(page.getByRole("button", { name: "Jump to newest" })).toBeVisible();
  const before = await topOf(target);
  const drawn = await rows(page).count();
  expect(drawn).toBeLessThan(100);

  await drawAll(page, async () => {
    expect(Math.abs((await topOf(target)) - before)).toBeLessThanOrEqual(1);
  });
});

test("a log of big repeats draws its older rolls as they are scrolled to", async ({ page }) => {
  await seedLog(page, "100x d6");
  await page.reload();
  await expect(rows(page)).toHaveCount(10);
  await expect(row(page, COUNT)).toBeInViewport();
  const oldest = row(page, COUNT - 9);
  await oldest.evaluate((el) => {
    el.scrollIntoView({ block: "start" });
  });
  await expect(rows(page)).toHaveCount(11);
  await expect(oldest).toBeInViewport();
});

test("the keyboard reaches the oldest roll before it has been drawn", async ({ page }) => {
  await seedLog(page);
  await holdIdleWork(page);
  await page.reload();
  await expect(row(page, COUNT)).toBeInViewport();
  const formula = page.getByLabel("Formula");
  await formula.press("Shift+Tab");
  const drawn = await rows(page).count();
  expect(drawn).toBeLessThan(100);
  await expectClean(page);
  await rows(page).first().focus();
  await page.keyboard.press("ArrowUp");
  await expect(row(page, COUNT - drawn)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(row(page, 1)).toBeFocused();
  await expect(row(page, 1)).toBeInViewport();
  await page.keyboard.press("End");
  await expect(row(page, COUNT)).toBeFocused();
});

test("Escape from the box goes to the same row whether or not it has been drawn", async ({
  page,
}) => {
  await seedLog(page);
  await holdIdleWork(page);
  await page.reload();
  await expect(row(page, COUNT)).toBeInViewport();
  expect(await rows(page).count()).toBeLessThan(100);
  await page.getByLabel("Formula").press("Escape");
  await expect(row(page, 1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Formula")).toBeFocused();
});

test("clearing a full log can be undone, and rolls still follow", async ({ page }) => {
  await seedLog(page);
  await page.reload();
  await expect(rows(page)).toHaveCount(COUNT);
  await page.getByRole("button", { name: "Roll log menu" }).click();
  await page.getByRole("menuitem", { name: "Clear roll log" }).click();
  await page.getByRole("button", { name: "Yes, clear" }).click();
  await expect(log(page)).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows(page)).toHaveCount(COUNT);
  await expect(row(page, COUNT)).toBeInViewport();
  await page.getByLabel("Formula").fill("d6");
  await page.getByLabel("Formula").press("Enter");
  await expect(rows(page)).toHaveCount(COUNT);
  await expect(rows(page).last()).toContainText("d6");
  await expect(rows(page).last()).toBeInViewport();
  await expect(row(page, 1)).toHaveCount(0);
});

test("a roll in one tab redraws only its own row in another", async ({ context, page }) => {
  await seedLog(page);
  await page.reload();
  await expect(rows(page)).toHaveCount(COUNT);
  const other = await context.newPage();
  await other.goto("/");
  await other.getByLabel("Formula").fill("d6");
  await expect(rows(other)).toHaveCount(COUNT);
  await page.evaluate(() => Reflect.set(globalThis, "__rollinLogRenders", 0));
  await other.getByLabel("Formula").press("Enter");
  await expect(rows(page).last()).toContainText("d6");
  const renders = await page.evaluate(() => Number(Reflect.get(globalThis, "__rollinLogRenders")));
  expect(renders).toBeLessThan(5);
});
