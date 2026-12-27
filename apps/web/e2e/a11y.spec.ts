import { expect, type Page, test } from "@playwright/test";

import { expectClean, settleAnimations } from "./axe";
import { openPanel, rollOnce } from "./helpers";
import { log } from "./layout";
import { openSeeded } from "./seed";

async function expectControlBorders(page: Page, where: string) {
  const weak = await page.evaluate(() => {
    type RGBA = [number, number, number, number];
    const pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const parse = (c: string): RGBA => {
      if (pixel === null) throw new Error("no 2d canvas to read colours with");
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = c;
      pixel.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = pixel.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top: RGBA, under: RGBA): RGBA => {
      const a = top[3];
      return [0, 1, 2].map((i) => (top[i] ?? 0) * a + (under[i] ?? 0) * (1 - a)).concat(1) as RGBA;
    };
    const lum = (c: RGBA) =>
      [0, 1, 2]
        .map((i) => {
          const s = (c[i] ?? 0) / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
    const behind = (el: Element): RGBA => {
      const layers: RGBA[] = [];
      for (let e: Element | null = el.parentElement; e; e = e.parentElement) {
        const bg = parse(getComputedStyle(e).backgroundColor);
        if (bg[3] > 0) layers.push(bg);
        if (bg[3] === 1) break;
      }
      return layers.reduceRight((under, top) => over(top, under), [255, 255, 255, 1] as RGBA);
    };
    const out: string[] = [];
    const controls = document.querySelectorAll(
      "button, a[href], textarea, select, input:not([type=radio]):not([type=checkbox]):not([type=hidden])",
    );
    for (const el of controls) {
      const s = getComputedStyle(el);
      if (!(el as HTMLElement).checkVisibility?.() || s.borderTopStyle === "none") continue;
      if (Number.parseFloat(s.borderTopWidth) === 0) continue;
      const border = parse(s.borderTopColor);
      if (border[3] === 0) continue;
      const back = behind(el);
      const a = lum(over(border, back));
      const b = lum(back);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 3) {
        const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30);
        out.push(`${el.tagName} "${name}" border ${ratio.toFixed(2)}:1`);
      }
    }
    return out;
  });
  expect(weak, `${where}: control borders under 3:1`).toEqual([]);
}

async function openPopulated(page: Page) {
  await openSeeded(
    page,
    {
      characters: {
        active: "aria",
        characters: [
          { name: "default", vars: {}, presets: {} },
          { name: "aria", title: "Aria", vars: { str: 3 }, presets: { attack: "d20+@str" } },
        ],
      },
    },
    "attack",
  );
  await rollOnce(page, "2d6+3");
  await expect(log(page)).toContainText("2d6+3");
  await settleAnimations(page);
}

const DIALOGS: [string, [string, "page" | "panel", string | RegExp][]][] = [
  [
    "preset dialogs and settings",
    [
      ["new preset", "page", "New preset"],
      ["edit preset", "panel", "Edit attack"],
      ["settings", "page", /Settings/],
    ],
  ],
  [
    "character and variable dialogs",
    [
      ["new character", "panel", "New character"],
      ["edit character", "panel", "Edit Aria"],
      ["new variable", "panel", "New variable"],
      ["edit variable", "page", /^Edit @str/u],
    ],
  ],
];

async function openDialog(page: Page, from: "page" | "panel", name: string | RegExp) {
  const opener = from === "panel" ? await openPanel(page) : page;
  await opener.getByRole("button", { name }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.filter({ hasNotText: "Characters and presets" })).toBeVisible();
  await expect(dialog).toHaveCount(1);
}

function passesAxe(scheme: "light" | "dark"): void {
  test(`the page, delete and clear prompts and palette pass axe in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto("/");
    await expectClean(page, "empty page");
    await openPopulated(page);
    await expectClean(page, "populated page");
    await expectControlBorders(page, "populated page");

    const dialog = page.getByRole("dialog");
    const panel = await openPanel(page);
    await expectClean(page, "characters and presets");
    await expectControlBorders(page, "characters and presets");
    await panel.getByRole("button", { name: "Edit attack" }).click();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expectClean(page, "confirm delete");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await page.getByLabel("Formula").focus();
    await page.keyboard.press("ControlOrMeta+k");
    const search = page.getByRole("combobox", { name: /Search presets/ });
    await expect(search).toBeFocused();
    await expectClean(page, "palette");
    await expectControlBorders(page, "palette");
    await search.fill("clear");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Yes, clear" })).toBeFocused();
    await expectClean(page, "clear confirmation");
    await page.keyboard.press("Escape");
  });

  for (const [group, openers] of DIALOGS) {
    test(`${group} pass axe in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openPopulated(page);
      const dialog = page.getByRole("dialog");
      for (const [where, from, name] of openers) {
        await openDialog(page, from, name);
        await expectClean(page, where);
        await expectControlBorders(page, where);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(page.locator(":focus")).not.toHaveJSProperty("tagName", "BODY");
      }
    });
  }
}

test.describe("every screen", () => {
  passesAxe("light");
  passesAxe("dark");
});

test("a press outside a form dialog keeps what was typed; settings still closes", async ({
  page,
}) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "New preset" }).click();
  await dialog.getByLabel("Name").fill("Fireball");
  await page.mouse.click(5, 400);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Name")).toHaveValue("Fireball");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /Settings/ }).click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 400);
  await expect(dialog).toBeHidden();
});

test("the whole page can be tabbed through without a trap, and every stop shows focus", async ({
  page,
}) => {
  await openPopulated(page);
  const seen = new Set<string>();
  let timesRound = 0;
  for (let presses = 0; timesRound < 2; presses += 1) {
    expect(presses, "Tab reaches the end of the page and starts again").toBeLessThan(80);
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      const ring = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
      const path = `${el.tagName}:${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30) ?? ""}`;
      const probe = document.createElement("span");
      probe.style.color = "var(--sm-signal-ink)";
      document.body.append(probe);
      const signalInk = getComputedStyle(probe).color;
      probe.remove();
      const signal = style.outlineColor === signalInk;
      return { path, ring, signal, matches: el.matches(":focus-visible") };
    });
    if (stop === null) {
      timesRound += 1;
      continue;
    }
    expect(stop.matches, `${stop.path} is focus-visible`).toBe(true);
    if (!/^(DIV|LI):/.test(stop.path)) {
      expect(stop.ring, `${stop.path} shows a focus ring`).toBe(true);
      expect(stop.signal, `${stop.path} rings in signal-ink`).toBe(true);
    }
    seen.add(stop.path);
  }
  expect(seen.size).toBeGreaterThan(10);
});

function movingTransitions(): string[] {
  const still = new Set(["opacity", "color", "background-color", "border-color"]);
  return [...document.querySelectorAll("*")].flatMap((el) => {
    const s = getComputedStyle(el);
    const durations = s.transitionDuration
      .split(",")
      .map((d) => Number.parseFloat(d) * (d.trim().endsWith("ms") ? 1 : 1000));
    return s.transitionProperty
      .split(",")
      .map((p) => p.trim())
      .filter((p, i) => (durations[i] ?? durations[0] ?? 0) > 0 && !still.has(p))
      .map((p) => `${el.tagName.toLowerCase()}.${el.className}: ${p}`);
  });
}

test("reduced motion keeps quick fades but moves nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await rollOnce(page, "2d6");
  expect(await page.evaluate(movingTransitions)).toStrictEqual([]);
});
