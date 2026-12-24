import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.join(import.meta.dir, "../../..");
const nothing = "0".repeat(40);
const inherited = ["CI", "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"];
const cleanEnv = ["env", ...inherited.flatMap((name) => ["-u", name])];

function run(cwd: string, command: string[], input = "") {
  const [program = "", ...args] = [...cleanEnv, ...command];
  const { status, stdout } = spawnSync(program, args, {
    cwd,
    encoding: "utf8",
    input,
    windowsHide: true,
  });
  return { status, stdout: stdout.trim() };
}

describe("running the checks", () => {
  let repo: string;
  const git = (...args: string[]) => run(repo, ["git", ...args]).stdout;
  const write = (file: string, text: string) => {
    writeFileSync(path.join(repo, file), text);
  };
  const commit = (message: string) => {
    git("add", "--all");
    git("commit", "-q", "--no-verify", "-m", message);
  };
  const check = () => run(repo, ["bun", "run", "check"]).status;
  const push = () => {
    const refs = `refs/heads/x ${git("rev-parse", "HEAD")} refs/heads/x ${nothing}\n`;
    return run(repo, ["vendor/base/tooling/hooks/pre-push"], refs).status;
  };
  const timesChecked = () => readFileSync(path.join(repo, ".git/ran"), "utf8").length;

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), "rollin-checks-"));
    const tooling = "vendor/base/tooling";
    cpSync(path.join(root, tooling), path.join(repo, tooling), { recursive: true });
    const scripts = {
      check: "bun vendor/base/tooling/run.mjs check",
      "check:all": "printf x >> .git/ran && test ! -f broken",
    };
    write(
      "package.json",
      JSON.stringify({ packageManager: `bun@${process.versions.bun}`, scripts }),
    );
    git("init", "-q");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test");
    commit("first");
  });

  afterEach(() => {
    rmSync(repo, { recursive: true, force: true });
  });

  it("doesn't repeat them on push when the same files just passed", () => {
    expect(check()).toBe(0);
    expect(push()).toBe(0);
    expect(timesChecked()).toBe(1);
  });

  it("counts files checked just before they were committed", () => {
    write("new.txt", "new");
    expect(check()).toBe(0);
    commit("second");
    expect(push()).toBe(0);
    expect(timesChecked()).toBe(1);
  });

  it("repeats them when the pushed commit differs from what passed", () => {
    expect(check()).toBe(0);
    write("new.txt", "new");
    commit("second");
    expect(push()).toBe(0);
    expect(timesChecked()).toBe(2);
  });

  it("stops the push when the checks failed", () => {
    write("broken", "");
    commit("broken");
    expect(check()).not.toBe(0);
    expect(push()).not.toBe(0);
    expect(timesChecked()).toBe(2);
  });
});
