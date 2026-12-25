import { describe, expect, it } from "vitest";

import { BACKUP_STATE_KEY, REMIND_AFTER_MS } from "./backup";
import { PRESETS_KEY } from "./presets";
import { startedWith } from "./storage/fake";

const NOW = 10 * REMIND_AFTER_MS;

async function unsavedFor(unsavedSince: number, now = () => NOW) {
  const { saved } = await startedWith(
    { [PRESETS_KEY]: { hit: "d20" }, [BACKUP_STATE_KEY]: { unsavedSince } },
    now,
  );
  return saved;
}

describe("the backup reminder", () => {
  it("is due once data has gone unsaved for long enough", async () => {
    expect.hasAssertions();
    const due = await unsavedFor(NOW - REMIND_AFTER_MS);
    expect(due.state().backupDue).toBe(true);
    const early = await unsavedFor(NOW - REMIND_AFTER_MS + 1);
    expect(early.state().backupDue).toBe(false);
  });

  it("falls due while the page stays open, with nothing else changing", async () => {
    expect.hasAssertions();
    const clock = { now: NOW };
    const saved = await unsavedFor(NOW - REMIND_AFTER_MS + 5, () => clock.now);
    expect(saved.state().backupDue).toBe(false);
    clock.now += 5;
    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
    expect(saved.state().backupDue).toBe(true);
  });

  it("stops being due when the data is backed up", async () => {
    expect.hasAssertions();
    const saved = await unsavedFor(0);
    expect(saved.state().backupDue).toBe(true);
    const handed: unknown[] = [];
    await saved.exportBackup((backup) => {
      handed.push(backup);
    });
    expect(handed).toHaveLength(1);
    expect(saved.state().backupDue).toBe(false);
  });

  it("waits after being dismissed", async () => {
    expect.hasAssertions();
    const saved = await unsavedFor(0);
    expect(saved.state().backupDue).toBe(true);
    saved.dismissBackupReminder();
    expect(saved.state().backupState.dismissedAt).toBe(NOW);
    expect(saved.state().backupDue).toBe(false);
  });
});
