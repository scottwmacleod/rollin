import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export async function openUnloaded(page: Page): Promise<() => Promise<void>> {
  await page.addInitScript(() => {
    Object.assign(globalThis, { rollinTestSample: true });
    const { promise: released, resolve: release } = Promise.withResolvers<Event>();
    globalThis.addEventListener("finish-loading", release, { once: true });
    const open = indexedDB.open.bind(indexedDB);
    indexedDB.open = (name, version) => {
      const request = open(name, version);
      Object.defineProperty(request, "onsuccess", {
        get: () => null,
        set: (opened: () => void) => {
          request.addEventListener("success", () => {
            void released.then(opened);
          });
        },
      });
      return request;
    };
  });
  await page.goto("/");
  return async () => {
    await page.evaluate(() => globalThis.dispatchEvent(new Event("finish-loading")));
    await expect(page.getByRole("button", { name: "New preset" })).toBeVisible();
  };
}
