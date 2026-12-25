import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = path.join(import.meta.dir, "../../..");
const app = "apps/web/src/App.tsx";

function envWithoutGit() {
  return Object.fromEntries(Object.entries(Bun.env).filter(([name]) => !name.startsWith("GIT_")));
}

function run(cwd: string, command: string, ...args: string[]): string {
  return execFileSync(command, args, {
    cwd,
    env: envWithoutGit(),
    encoding: "utf8",
    stdio: "pipe",
    windowsHide: true,
  });
}

describe("pre-commit hook", () => {
  let tree: string;

  beforeEach(() => {
    tree = path.join(mkdtempSync(path.join(tmpdir(), "rollin-hook-")), "tree");
    run(root, "git", "worktree", "add", "--detach", tree, "HEAD");
    run(tree, "bun", "install", "--frozen-lockfile", "--ignore-scripts");
    run(tree, "bun", "apps/web/scripts/copy-tokens.mjs");
  });

  afterEach(() => {
    if (!existsSync(tree)) return;
    run(root, "git", "worktree", "remove", "--force", tree);
    rmSync(path.join(tree, ".."), { recursive: true, force: true });
  });

  it("leaves suppressed lint findings alone in a file it commits", () => {
    const file = path.join(tree, app);
    const original = readFileSync(file, "utf8");
    const edited = original.replace(/won.t be kept/u, "won’t be saved");
    expect(edited).not.toBe(original);
    writeFileSync(file, edited);
    run(tree, "git", "add", app);

    run(tree, path.join(root, "vendor/base/tooling/hooks/pre-commit"));

    expect(run(tree, "git", "show", `:${app}`)).toBe(edited);
  }, 60_000);
});
