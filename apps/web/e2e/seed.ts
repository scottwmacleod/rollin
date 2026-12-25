import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const BLANK = "/blank-page-for-seeding";

async function replaceSavedData(saved: Record<string, unknown>): Promise<void> {
  indexedDB.deleteDatabase("rollin");
  const open = indexedDB.open("rollin", 1);
  open.addEventListener("upgradeneeded", () => {
    const store = open.result.createObjectStore("kv");
    for (const [key, value] of Object.entries(saved)) store.put(value, key);
  });
  await new Promise<void>((resolve, reject) => {
    open.addEventListener("success", () => {
      open.result.close();
      resolve();
    });
    open.addEventListener("error", () => {
      reject(new Error("The saved data couldn't be seeded", { cause: open.error }));
    });
  });
}

export async function openSeeded(
  page: Page,
  saved: Record<string, unknown>,
  shownOnceLoaded: string,
): Promise<void> {
  await page.route(`**${BLANK}`, async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Seeding</title>",
    });
  });
  await page.goto(BLANK);
  await page.evaluate(replaceSavedData, saved);
  await page.goto("/");
  await expect(page.getByText(shownOnceLoaded).filter({ visible: true }).first()).toBeVisible();
}

export function numberedPresets(count: number): Record<string, string> {
  return Object.fromEntries(
    Array.from({ length: count }, (_, i) => [
      `preset${String(i + 1).padStart(2, "0")}`,
      `1d20+${i + 1}`,
    ]),
  );
}
