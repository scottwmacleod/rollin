import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export async function settleAnimations(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
}

export async function axe(page: Page): Promise<AxeBuilder> {
  await settleAnimations(page);
  return new AxeBuilder({ page });
}

export async function expectClean(page: Page, where: string): Promise<void> {
  const builder = await axe(page);
  const { violations } = await builder.analyze();
  expect(
    violations.map(
      (v) => `${where}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target).join(" ")}`,
    ),
  ).toEqual([]);
}
