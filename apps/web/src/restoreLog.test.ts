import { roll } from "@rollin/engine";
import { describe, expect, it } from "vitest";

import { ROLL_LOG_KEY } from "./rollLog.ts";
import { settle, startedWith } from "./storage/fake";

const report = roll("3", () => 1);
describe("putting a cleared roll log back", () => {
  it("restores the rolls and saves them again", async () => {
    expect.hasAssertions();
    const { fake, saved } = await startedWith();
    saved.addRoll("3", report);
    saved.addRoll("3", report);
    await settle();
    const before = saved.state().entries;
    saved.clearLog();
    await settle();
    saved.restoreLog(before);
    await settle();
    expect(saved.state().entries).toStrictEqual(before);
    expect(fake.peek(ROLL_LOG_KEY)).toHaveLength(2);
  });

  it("puts the cleared rolls back ahead of rolls made since", async () => {
    expect.hasAssertions();
    const { saved } = await startedWith();
    saved.addRoll("3", report);
    await settle();
    const before = saved.state().entries;
    saved.clearLog();
    saved.addRoll("4", report);
    await settle();
    saved.restoreLog(before);
    await settle();
    expect(saved.state().entries.map((e) => e.input)).toStrictEqual(["3", "4"]);
    expect(new Set(saved.state().entries.map((e) => e.id)).size).toBe(2);
  });
});
