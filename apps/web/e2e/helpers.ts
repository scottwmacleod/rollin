import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

export async function script(page: Page, ...dice: [sides: number, face: number][]): Promise<void> {
  await page.addInitScript(
    (draws) =>
      Object.assign(globalThis, { __rollinDice: draws.map(([sides, face]) => ({ sides, face })) }),
    dice,
  );
}

export async function rollOnce(page: Page, formula: string): Promise<void> {
  await page.getByLabel("Formula").fill(formula);
  await page.getByLabel("Formula").press("Enter");
}

const panelOf = (page: Page): Locator =>
  page.getByRole("dialog", { name: "Characters and presets" });

export async function openPanel(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: /^Character:/u }).click();
  await expect(panelOf(page)).toBeVisible();
  return panelOf(page);
}

export async function closePanel(page: Page): Promise<void> {
  await panelOf(page).getByRole("button", { name: "Close" }).click();
  await expect(panelOf(page)).toHaveCount(0);
}

export async function pressInPanel(page: Page, name: RegExp | string): Promise<void> {
  const panel = await openPanel(page);
  await panel.getByRole("button", { name }).click();
}

export const presetRow = (page: Page): Locator =>
  page.getByRole("list", { name: "Preset shortcuts" });

export const variableRow = (page: Page): Locator =>
  page.getByRole("list", { name: "Variable shortcuts" });

export async function newCharacter(page: Page, name: string, system?: string): Promise<void> {
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "New character" }).click();
  const dialog = page.getByRole("dialog", { name: "New character" });
  await dialog.getByLabel("Name").fill(name);
  if (system !== undefined) await dialog.getByLabel("Game system").selectOption(system);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();
}

export async function setVariable(page: Page, name: string, value: string): Promise<void> {
  const panel = await openPanel(page);
  await panel.getByRole("button", { name: "New variable" }).click();
  const dialog = page.getByRole("dialog", { name: "New variable" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Value").fill(value);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function savePreset(
  page: Page,
  { name, formula, scope }: { name: string; formula: string; scope?: string },
): Promise<void> {
  await page.getByRole("button", { name: "New preset" }).click();
  const dialog = page.getByRole("dialog", { name: "New preset" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Formula").fill(formula);
  if (scope !== undefined) await dialog.getByLabel(scope).check();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
}

export function stored(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    (k) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("rollin");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains("kv")) {
            db.close();
            resolve(undefined);
            return;
          }
          const get = db.transaction("kv").objectStore("kv").get(k);
          get.onsuccess = () => {
            db.close();
            resolve(get.result);
          };
          get.onerror = () => reject(get.error);
        };
      }),
    key,
  );
}

export async function failSaving(page: Page, key: string): Promise<void> {
  await page.evaluate((failing) => {
    const store = IDBObjectStore.prototype;
    const method = <K extends keyof IDBObjectStore>(name: K): IDBObjectStore[K] => store[name];
    store.put = new Proxy(method("put"), {
      apply: (put, self: IDBObjectStore, args: [unknown, IDBValidKey]) => {
        const request = Reflect.apply(put, self, args);
        if (args[1] === failing) self.transaction.abort();
        return request;
      },
    });
  }, key);
}

export async function failReading(page: Page, key: string, times: number): Promise<void> {
  await page.addInitScript(
    ({ failing, count }) => {
      const store = IDBObjectStore.prototype;
      const method = <K extends keyof IDBObjectStore>(name: K): IDBObjectStore[K] => store[name];
      let left = count;
      store.get = new Proxy(method("get"), {
        apply: (get, self: IDBObjectStore, args: [IDBValidKey]) => {
          const request = Reflect.apply(get, self, args);
          if (args[0] === failing && left > 0) {
            left -= 1;
            self.transaction.abort();
          }
          return request;
        },
      });
    },
    { failing: key, count: times },
  );
}

export async function closeStorage(page: Page, { cleared }: { cleared: boolean }): Promise<void> {
  await page.evaluate((isCleared) => {
    const database = IDBDatabase.prototype;
    const method = <K extends keyof IDBDatabase>(name: K): IDBDatabase[K] => database[name];
    const transaction = method("transaction");
    database.transaction = new Proxy(transaction, {
      apply: (start, self: IDBDatabase, args: Parameters<IDBDatabase["transaction"]>) => {
        database.transaction = transaction;
        self.close();
        document.documentElement.dataset.storageClosed = "";
        if (isCleared) indexedDB.deleteDatabase("rollin");
        return Reflect.apply(start, self, args);
      },
    });
  }, cleared);
}

export async function appMetClosedStorage(page: Page): Promise<void> {
  await expect(page.locator("html[data-storage-closed]")).toBeAttached();
}

export async function expectSavedRolls(page: Page, count: number | null): Promise<void> {
  await expect
    .poll(async () => {
      const rolls = await stored(page, "rollLog");
      return Array.isArray(rolls) ? rolls.length : null;
    })
    .toBe(count);
}
