import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const ORIGIN = "http://127.0.0.1:4173";

export async function openSeeded(
  page: Page,
  saved: Record<string, unknown>,
  shownOnceLoaded: string,
): Promise<void> {
  const state = {
    cookies: [],
    origins: [
      {
        origin: ORIGIN,
        localStorage: [],
        indexedDB: [
          {
            name: "rollin",
            version: 1,
            stores: [
              {
                name: "kv",
                autoIncrement: false,
                indexes: [],
                records: Object.entries(saved).map(([key, value]) => ({ key, value })),
              },
            ],
          },
        ],
      },
    ],
  };
  await page.goto("about:blank");
  await page.context().setStorageState(state);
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
