# Implement loop

Repo-specific rules for `/implement`. The global `/implement` skill stays generic; where this file is more specific, this file wins. It overrides the global "commit to the current branch" with one branch and one PR per issue.

The loop runs unattended. A human is interrupted only when a rule below says so.

## Queue

- With no argument, work the open issues labelled `ready-for-agent`, lowest number first. Label meanings are in `triage-labels.md`.
- `/implement #n` runs only that issue and ignores the queue.
- Skip an issue while any blocker is open. Read blockers from the `Blocked by:` line in the issue body (`gh issue view <n>`) and check each referenced issue's state; the native dependency edge (see `issue-tracker.md`) mirrors it for the GitHub UI but is not needed here.
- After every merge, re-query the queue from scratch so newly unblocked issues are picked up. Stop when nothing unblocked is left. Never invent work.
- If an issue's acceptance criteria are missing or not testable, swap `ready-for-agent` for `needs-info`, comment what is missing, and move on.

## Touches

Each issue may carry one line in its body: `**Touches:** ` followed by comma-separated backticked paths or globs, e.g. ``**Touches:** `packages/engine/src/**`, `apps/web/e2e/roll.spec.ts` ``. This is the only definition of the format.

- Run at most 3 issues at once, and only if their `Touches:` globs are pairwise disjoint.
- An issue with no `Touches:` line runs alone.
- After a builder finishes, compare `git diff --name-only origin/main...HEAD` with the declared globs. If it strays into another running issue's paths, pause the later issue until the earlier one merges, then rebase it.

## Per issue

1. **Branch.** `agent/<n>-<slug>` from fresh `origin/main`, in its own checkout. In T3, start builders with `delegate_task` (call `orchestrator_capabilities` once per thread first), which gives each its own checkout; do not run `git worktree add` there. Outside T3, use the `Agent` tool with `isolation: "worktree"`.
2. **Build.** Implement with `/tdd`, running single tests as you go, and commit on the branch. Whoever builds (the main thread or a builder subagent) never touches the issue labels.
3. **Verify (main thread).** The main thread runs these on the finished branch and reads the output; a subagent saying "tests pass" is not evidence:
   - `bun run check` (token drift, typecheck, `bun lint`, Biome, `bun fmt`, `bun test`, Playwright with axe)
   - then reads the diff against every acceptance criterion. If anything fails or is missing, fix it and verify again.
4. **Review.** Run `/code-review` once on the finished branch. Running it in a fresh subagent that returns findings only is worth it when the main thread wrote the code, because a clean context reads the diff as a reviewer would.
   - **Clear** means no correctness, standards or spec findings. Nits do not block; ignore them, or file `needs-triage` issues if they matter.
   - Fix blocking findings, then go back to step 3. Maximum 3 review rounds.
5. **Stop check.** Run the human-stop triggers below against the diff.
6. **PR.** Push the branch and open the PR with `Closes #n`. If step 5 tripped, open it as a draft with the label (`gh pr create --draft --label hold`) and then run `gh pr ready`, so the label is on before auto-merge can see the PR; `gh pr create` adds labels in a second call, and a docs-only PR can pass CI in seconds. Never run `gh pr merge`: the `auto-merge` workflow turns on squash auto-merge for every PR without the `hold` label.
7. **Wait.** The main thread waits for CI, never a subagent. In T3 call `link_pull_request` on the new PR, then `watch_pull_request`, and end the turn; call `unwatch_pull_request` once the PR is merged or abandoned. Outside T3 poll `gh pr view <n> --json state,statusCheckRollup`. Do not use `sleep` loops or `gh pr checks --watch` where the harness forbids waiting.
8. **Resolve.**
   - `MERGED`: `git fetch origin` (every branch is cut from `origin/main`, so local `main` is never needed), then go back to the queue.
   - Branch behind `main`: nothing to do, the branch doesn't have to be up to date. If it conflicts, merge `origin/main` into it, then verify (step 3) again.
   - `hold` label on: the PR waits for a human. It is not stuck; leave it and go back to the queue.
   - Infrastructure failure (runner error, network): `gh run rerun --failed`, at most 2 times.
   - Real failure: read the logs, fix, push, verify (step 3) again. Maximum 3 attempts.

## Giving up

When a limit is hit (3 review rounds, 3 CI fix attempts, or an unresolvable conflict): replace `ready-for-agent` with `ready-for-human`, comment with what was tried and where it stuck, close the PR, keep the branch, and continue with the next issue. One stuck issue never halts the run. Issues it blocks stay blocked and go in the report.

## Human-stop triggers

Checked by the main thread against the PR diff. If any fires: open the PR with the `hold` label, replace `ready-for-agent` with `ready-for-human` on the issue, comment why, and continue with other issues. Dependents stay blocked until a human merges.

The `hold` label is the stop. `.github/workflows/auto-merge.yml` (with `reusable-auto-merge.yml`) never turns auto-merge on for a PR that carries it; adding the label later turns auto-merge off, and removing it turns auto-merge back on. A human merges a held PR by removing the label or merging it by hand. Never remove `hold` yourself.

- Renames or removes the `ci` job in `.github/workflows/ci.yml`, which is the required check, or changes the reusable workflows it runs (`.github/workflows/reusable-*.yml`).
- Adds or edits anything that publishes or releases: a release workflow, `bun publish`, tokens, `secrets.*`.
- Uses `pull_request_target` or `workflow_run`, or widens workflow `permissions:` beyond `contents: read`.
- Edits this file or `.claude/settings.json` (the loop's own rules).

## Subagents and models

Start the session on Opus. Use subagents when they pay for themselves, not by default: a builder subagent per issue when issues run in parallel (each needs its own checkout and its own context), and a fresh-context reviewer in step 4. A single issue run alone is usually cheaper and just as good built by the main thread. Pick a subagent's model by the work: `sonnet` for building and fixing, `opus` for review or a fix that has already failed twice. Pushing and opening a PR is a few commands, so it stays in the main thread.

Why: Anthropic found that mandatory delegation and fixed sub-agent roles cost more without better results, because the main agent often redoes the subagent's lookups ([Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/), 8 Dec 2026).

## Prerequisites

The loop never installs tools. If a ticket needs one that is missing, swap `ready-for-agent` for `needs-info`, comment which tool, and move on. Tools currently expected: Bun, at the version in `package.json`'s `packageManager`.

## Permissions

`.claude/settings.json` holds the allowlist and denylist so the loop does not prompt. The denylist is best-effort pattern matching, not enforcement: the real guard for `main` is branch protection. Any command not on the allowlist will prompt and stall an unattended run, so add it there before relying on it in this file.

## Final report

When the queue is exhausted, report in this order: PRs stopped by a human-stop trigger, stuck issues (`ready-for-human`), still-blocked issues, merged PRs.
