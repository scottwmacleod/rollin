# CI and tests

Read this before writing or changing a test, a workflow or a check. The shared rules are in [`sm-conventions.md`](sm-conventions.md).

## CI

- One required check, named `ci`, built from the repo's own reusable workflows (`.github/workflows/reusable-*.yml`). Dependabot keeps the actions in them pinned and current.
- The full suite runs on every PR. A branch doesn't have to be up to date with the default branch to merge, so auto-merge doesn't stall when the default branch moves. A new commit cancels the run in progress.
- Budget: a result in under 2 minutes at the median and under 3 at p95. Each job has its own budget and fails when it runs over.
- Never get faster by hiding failures: no retries, no wider timeouts, no skipped tests, no `continue-on-error`. A check that needs a retry has a bug; find it.

## Tests

- Tests run in random order (`randomize = true` in `bunfig.toml`, or `sequence.shuffle: true` where Vitest remains), and each file gets a fresh global (`bun test --parallel`), so no test may depend on another running first.
- Each test file cleans up after itself: restore mocks (`vi.restoreAllMocks()`), switch fake timers back to real ones, unstub globals and environment variables (`vi.unstubAllGlobals()`, `vi.unstubAllEnvs()`), unmount what it rendered, and clear storage it wrote. Put the cleanup in `afterEach`, not at the end of a test, so it runs when the test fails.
- No module-level state that one test changes and another reads.
- Never commit `.only` or `.skip`.
- Accessibility (axe), contrast and Lighthouse checks guard what Scott can't check by reading code. Never weaken them to get a PR through.
