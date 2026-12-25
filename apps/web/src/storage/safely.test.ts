import { roll } from "@rollin/engine";
import { describe, expect, it, vi } from "vitest";

import { ROLL_LOG_KEY } from "../rollLog.ts";
import { settle, startedWith } from "./fake";
import { afterPaint } from "./safely";

const report = roll("3", () => 1);

function stubPage() {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const view = new EventTarget();
  let count = 0;
  let last = 0;
  const frames = new Map<number, () => void>();
  vi.stubGlobal("document", page);
  vi.stubGlobal("addEventListener", view.addEventListener.bind(view));
  vi.stubGlobal("removeEventListener", view.removeEventListener.bind(view));
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => {
    last += 1;
    frames.set(last, run);
    return last;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  return {
    run: () => {
      count += 1;
    },
    runs: () => count,
    page,
    leave: () => view.dispatchEvent(new Event("pagehide")),
    paint: async () => {
      const due = [...frames.values()];
      frames.clear();
      for (const run of due) run();
      await settle();
    },
  };
}

describe("work left until after the paint", () => {
  it("waits for the paint, and runs once however often it was asked", async () => {
    expect.hasAssertions();
    const screen = stubPage();
    const task = afterPaint(screen.run);
    task.soon();
    task.soon();
    await settle();
    expect(screen.runs()).toBe(0);
    await screen.paint();
    expect(screen.runs()).toBe(1);
    task.soon();
    await screen.paint();
    expect(screen.runs()).toBe(2);
  });

  it("runs at once, and only once, when the page is left or hidden", async () => {
    expect.hasAssertions();
    const screen = stubPage();
    const task = afterPaint(screen.run);
    task.soon();
    screen.leave();
    expect(screen.runs()).toBe(1);
    task.soon();
    screen.page.dispatchEvent(new Event("visibilitychange"));
    expect(screen.runs()).toBe(2);
    await screen.paint();
    screen.leave();
    expect(screen.runs()).toBe(2);
  });

  it("doesn't wait on a hidden page, which never paints", () => {
    const screen = stubPage();
    screen.page.visibilityState = "hidden";
    afterPaint(screen.run).soon();
    expect(screen.runs()).toBe(1);
  });

  it("can be hurried or dropped", async () => {
    expect.hasAssertions();
    const screen = stubPage();
    const task = afterPaint(screen.run);
    task.now();
    expect(screen.runs()).toBe(0);
    task.soon();
    task.now();
    expect(screen.runs()).toBe(1);
    task.soon();
    task.drop();
    await screen.paint();
    expect(screen.runs()).toBe(1);
  });

  it("saves rolls once shown, and never brings a cleared log back", async () => {
    expect.hasAssertions();
    const screen = stubPage();
    const { fake, saved } = await startedWith();
    saved.addRoll("d6", report);
    saved.addRoll("d8", report);
    await settle();
    expect(fake.peek(ROLL_LOG_KEY)).toBeUndefined();
    await screen.paint();
    expect(fake.peek(ROLL_LOG_KEY)).toHaveLength(2);
    saved.addRoll("d10", report);
    saved.clearLog();
    await screen.paint();
    expect(fake.peek(ROLL_LOG_KEY)).toBeUndefined();
  });

  it("saves a waiting roll before taking another tab's log", async () => {
    expect.hasAssertions();
    const screen = stubPage();
    const { fake, saved } = await startedWith();
    const written: unknown[] = [];
    const set = fake.storage.set.bind(fake.storage);
    fake.storage.set = async (key, value) => {
      written.push(value);
      await set(key, value);
    };
    saved.addRoll("d6", report);
    const mine = saved.state().entries;
    await fake.otherTab(ROLL_LOG_KEY, []);
    await screen.paint();
    expect(written).toStrictEqual([mine]);
  });
});
