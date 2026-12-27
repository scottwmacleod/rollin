import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { roll } from "@rollin/engine";

import { stored } from "./helpers";
import { log } from "./layout";
import { openSeeded } from "./seed";

interface SavedRoll {
  id: number;
  input: string;
  report: unknown;
}

export const COUNT = 500;
export const FEED_AT_FIRST = 40;
export const AT_FIRST = FEED_AT_FIRST + 1;

export const rows = (page: Page): Locator => log(page).getByRole("treeitem");

export function savedRolls(formula: string, count = COUNT): SavedRoll[] {
  const report = roll(formula, () => 1);
  if (!("ok" in report)) throw new Error(`${formula} didn't roll`);
  const { ok } = report;
  return Array.from({ length: count }, (_, i) => {
    const input = `roll ${i + 1}.`;
    return { id: i + 1, input, report: { ok: { ...ok, preset: [input, formula] } } };
  });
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

export async function likeSafari(page: Page): Promise<void> {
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

export async function openPartLog(
  page: Page,
  formula = "d20",
  count = COUNT,
): Promise<() => Promise<void>> {
  const addOlder = await holdOlderRows(page);
  await openSeeded(page, { rollLog: savedRolls(formula, count) }, `roll ${count}.`);
  await expect(log(page)).toHaveAttribute("aria-busy", "true");
  return addOlder;
}

export async function expectWholeLog(page: Page, count = COUNT): Promise<void> {
  await expect(rows(page)).toHaveCount(count);
  await expect(log(page)).toHaveAttribute("aria-busy", "false");
  await expect(rows(page).first()).toHaveAttribute("aria-posinset", "1");
  await expect(rows(page).last()).toHaveAttribute("aria-posinset", String(count));
  await expect(rows(page).first()).toHaveAttribute("aria-setsize", String(count));
}

export async function savedInputs(page: Page): Promise<unknown[]> {
  const saved = await stored(page, "rollLog");
  if (!Array.isArray(saved)) return [];
  return saved.map((entry: { input: string }) => entry.input);
}

export async function shownInputs(page: Page): Promise<string[]> {
  return log(page).evaluate((tree) =>
    [...tree.querySelectorAll(".log-row > :first-child, .big-roll-title")].map((name) =>
      name.textContent.trim(),
    ),
  );
}

export async function watchRow({ at, input }: { at: number; input: string }): Promise<number[]> {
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

export async function spokenRows(page: Page): Promise<string[]> {
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send("Accessibility.getFullAXTree");
  return nodes
    .filter((node) => node.role?.value === "treeitem")
    .map((node) => String(node.name?.value));
}
