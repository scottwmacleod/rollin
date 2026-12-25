import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.join(import.meta.dir, "../../..");
const nothing = "0".repeat(40);
const inherited = ["CI", "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "SM_PUSHING"];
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
      "check:all":
        "bun --version && printf x >> .git/ran && test ! -f broken && test ! -f .git/broken",
      lint: "bun vendor/base/tooling/run.mjs lint",
      "lint:all": "bun lint --no-script",
      "pre-push": "bun vendor/base/tooling/run.mjs pre-push",
      "pre-push:all": "printf x >> .git/ran && test ! -f broken",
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

  it("forgets a pass when the same files fail later", () => {
    expect(check()).toBe(0);
    write(".git/broken", "");
    expect(check()).not.toBe(0);
    rmSync(path.join(repo, ".git/broken"));
    expect(push()).toBe(0);
    expect(timesChecked()).toBe(3);
  });

  it("doesn't count a passing pre-push, which can skip browser tests", () => {
    expect(push()).toBe(0);
    expect(push()).toBe(0);
    expect(timesChecked()).toBe(2);
  });

  const usePinnedBun = (body: string) => {
    const folder = "home/.cache/sm-bun/99.0.0";
    mkdirSync(path.join(repo, folder), { recursive: true });
    writeFileSync(path.join(repo, folder, "bun"), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    const pkg = readFileSync(path.join(repo, "package.json"), "utf8");
    write("package.json", pkg.replace(`bun@${process.versions.bun}`, "bun@99.0.0"));
  };
  const withPinnedBun = (...args: string[]) =>
    run(repo, ["env", `HOME=${repo}/home`, "bun", ...args]);

  it("runs on the pinned Bun when the installed one is older", () => {
    usePinnedBun(`printf x >> .git/pinned\nexec "${process.execPath}" "$@"`);
    expect(withPinnedBun("run", "check").status).toBe(0);
    expect(existsSync(path.join(repo, ".git/pinned"))).toBe(true);
  });

  it("hands lint options to the pinned Bun's own linter", () => {
    usePinnedBun('echo "$@"');
    const { status, stdout } = withPinnedBun("run", "lint", "--no-script", "--fix");
    expect(status).toBe(0);
    expect(stdout).toBe("pass  bun lint --no-script --fix");
  });

  it("lists only lint findings on changed lines when older ones share the rule", () => {
    write("a.ts", "old\n");
    commit("second");
    write("a.ts", "old\nnew\n");
    usePinnedBun('echo "a.ts:1:1: error x(y): old"; echo "a.ts:2:1: error x(y): new"; exit 1');
    const { status, stdout } = withPinnedBun("run", "lint");
    expect(status).toBe(1);
    expect(stdout).toContain("a.ts:2:1");
    expect(stdout).not.toContain("a.ts:1:1");
  });

  it("tidies files in a check but never while pushing", () => {
    const pkg = readFileSync(path.join(repo, "package.json"), "utf8");
    const tidies = '"scripts":{"format:all":"touch .git/tidied",';
    write("package.json", pkg.replace('"scripts":{', tidies));
    expect(push()).toBe(0);
    expect(existsSync(path.join(repo, ".git/tidied"))).toBe(false);
    expect(check()).toBe(0);
    expect(existsSync(path.join(repo, ".git/tidied"))).toBe(true);
  });

  it("keeps lint allowances when a file can't be formatted", () => {
    write("oxlint-suppressions.json", "{}");
    mkdirSync(path.join(repo, "node_modules"));
    usePinnedBun('echo "$@" >> .git/calls');
    const pkg = readFileSync(path.join(repo, "package.json"), "utf8");
    write("package.json", pkg.replace('"scripts":{', '"scripts":{"format:all":"false",'));
    expect(withPinnedBun("run", "lint").status).toBe(0);
    expect(readFileSync(path.join(repo, ".git/calls"), "utf8")).not.toContain("prune");
  });

  it("keeps lint allowances until packages are installed", () => {
    write("oxlint-suppressions.json", "{}");
    usePinnedBun('echo "$@" >> .git/calls');
    expect(withPinnedBun("run", "lint").status).toBe(0);
    expect(readFileSync(path.join(repo, ".git/calls"), "utf8")).not.toContain("prune");
    mkdirSync(path.join(repo, "node_modules"));
    expect(withPinnedBun("run", "lint").status).toBe(0);
    expect(readFileSync(path.join(repo, ".git/calls"), "utf8")).toContain("prune");
  });

  it("refuses options it would otherwise drop", () => {
    expect(run(repo, ["bun", "run", "check", "--fix"]).status).toBe(1);
  });
});
