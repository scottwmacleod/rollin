import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { log } from "./layout";
import { savedRolls } from "./part-log";
import { openSeeded } from "./seed";

export const ROLLS = 60;

export const dialog = (page: Page): Locator => page.getByRole("dialog");

export const logArea = (page: Page): Locator => page.locator("[data-roll-area]");

export const earlierRow = (page: Page): Locator => log(page).getByRole("treeitem").nth(-3);

function complainWhenFocusIsHidden() {
  Element.prototype.setAttribute = new Proxy(Reflect.get(Element.prototype, "setAttribute"), {
    apply: (set, el: Element, args: [name: string, value: string]) => {
      Reflect.apply(set, el, args);
      if (args[0] === "aria-hidden" && el.contains(document.activeElement)) {
        reportError(new Error("aria-hidden was put over the element with focus"));
      }
    },
  });
}

export async function openWithLog(page: Page, count = ROLLS): Promise<string[]> {
  const complaints: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("aria-hidden")) complaints.push(message.text());
  });
  page.on("pageerror", ({ message }) => {
    complaints.push(message);
  });
  await page.addInitScript(complainWhenFocusIsHidden);
  await openSeeded(
    page,
    {
      rollLog: savedRolls("d20", count),
      globalPresets: { stab: "d6" },
      characters: {
        active: "aria",
        characters: [{ name: "aria", title: "Aria", vars: { str: 3 }, presets: {} }],
      },
    },
    `roll ${count}.`,
  );
  await expect(log(page).getByRole("treeitem")).toHaveCount(count);
  await expect(page.locator("[data-draw-when-idle] .log-row:not([data-drawn])")).toHaveCount(0);
  const screenReader = await page.context().newCDPSession(page);
  await screenReader.send("Accessibility.enable");
  return complaints;
}

export async function rowsReadAloud(page: Page): Promise<number> {
  const devtools = await page.context().newCDPSession(page);
  const { nodes } = await devtools.send("Accessibility.getFullAXTree");
  await devtools.detach();
  return nodes.filter((node) => !node.ignored && node.role?.value === "treeitem").length;
}

export async function expectCovered(page: Page): Promise<void> {
  await expect(dialog(page)).toHaveCount(1);
  await expect(logArea(page)).toHaveAttribute("aria-hidden", "true");
  await expect.poll(async () => rowsReadAloud(page)).toBe(0);
}

export async function expectUncovered(page: Page): Promise<void> {
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator("[data-roll-area]:is([aria-hidden], [inert])")).toHaveCount(0);
  await expect.poll(async () => rowsReadAloud(page)).toBeGreaterThan(0);
}

export async function pointsThatReachLog(page: Page): Promise<number> {
  return page.evaluate(() => {
    const step = 9;
    let reached = 0;
    for (let x = 0; x < innerWidth; x += step) {
      for (let y = 0; y < innerHeight; y += step) {
        if (document.elementFromPoint(x, y)?.closest("[data-roll-area]")) reached += 1;
      }
    }
    return reached;
  });
}

export async function pressKeys(page: Page, keys: string[]): Promise<void> {
  const [key, ...rest] = keys;
  if (key === undefined) return;
  await page.keyboard.press(key);
  await pressKeys(page, rest);
}

const REACHING = ["Tab", "Shift+Tab", "ArrowUp", "Home", "PageUp", "r", "End"];

function dropFocus(focused: Element[]) {
  for (const el of focused) if (el instanceof HTMLElement) el.blur();
}

export async function pressEveryKey(
  page: Page,
  { unfocused }: { unfocused: boolean },
): Promise<void> {
  const pressEach = async ([key, ...rest]: string[]): Promise<void> => {
    if (key === undefined) return;
    if (unfocused) await page.locator(":focus").evaluateAll(dropFocus);
    await pressKeys(page, [key, key, key, key]);
    await pressEach(rest);
  };
  await pressEach(REACHING);
}

export const selectedText = async (page: Page): Promise<string> =>
  page.evaluate(() => String(document.getSelection()));

export const scrolledTo = async (page: Page): Promise<number> =>
  page.locator("[data-roll-scroll]").evaluate((el) => el.scrollTop);

export const fromNewest = async (page: Page): Promise<number> =>
  page
    .locator("[data-roll-scroll]")
    .evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight));

export async function watchFocusInLog(page: Page): Promise<() => Promise<string | null>> {
  await page.evaluate(() => {
    document.addEventListener("focusin", ({ target }) => {
      if (target instanceof Element && target.closest("[data-roll-area]")) {
        document.documentElement.dataset.reachedLog = target.textContent;
      }
    });
  });
  return async () => page.evaluate(() => document.documentElement.dataset.reachedLog ?? null);
}

export function tabPastButtons(): void {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || event.defaultPrevented) return;
    event.preventDefault();
    const row = '[data-roll-area] [role="treeitem"][tabindex="0"]:not([inert], [inert] *)';
    document.querySelector<HTMLElement>(row)?.focus();
  });
}
