# CI and merging

Recorded on 2026-11-21 from the workflow comments they replace.

**One required check.** `ci` is the only check branch protection requires. It does real work first (build, bundle size, Lighthouse), then waits for the jobs that ran beside it: `checks` (drift, types, lint, unit tests) and the browser tests. It fails if any of them failed, was cancelled, or didn't finish in eight minutes. It reads the PR's changed files (hence `pull-requests: read`) to skip docs-only PRs, reads the run's jobs (hence `actions: read`), and posts one bundle-size comment per PR (hence `pull-requests: write`).

**Why `ci` waits instead of using `needs`.** A job that `needs` others can't start until they finish, so it waited about 7 seconds for a runner just to say yes (changed 25 Dec 2026). Browser tests are split six ways because they were the slowest part, and a runner costs nothing on a public repo. `e2eShards.test.ts` checks that every shard is waited for and that together they run every test once.

**Main runs daily.** A PR merged with `GITHUB_TOKEN` starts no workflow on `main`, so `ci` also runs daily on `main`. That run seeds the dependency cache and records `main`'s bundle sizes for the next PR to compare against.

**Auto-merge.** Every PR from this repo's own branches squash-merges once `ci` passes. A PR with the `hold` label never gets auto-merge; Scott removes it when he's happy for it to merge. Auto-merge is switched on with the `SM_MERGE_TOKEN` secret, so the merge starts `ci` on `main`. Dependabot PRs go through `dependabot-automerge.yml` instead: minor and patch updates merge once `ci` passes, and majors wait for Scott. Dependabot skips ui-sdk, a beta library kept behind `apps/web/src/ui`, which is upgraded by hand.

**Checks that aren't required.** `bun audit` runs but isn't required, because a new advisory could turn an unrelated PR red. A weekly workflow runs plain `tsc --noEmit` beside `bun check`; a red run means `bun check` missed an error, so file it and compare.

**22 Dec 2026.** Scott asked for the agent setup to be pared back. The weekly `behind` check and the no-comments check are gone, along with the installed skills, the shadcn MCP and the `docs/agents/` guides.

**No previews for pull requests (Scott, 25 Dec 2026).** Vercel's free plan allows 100 deployments a day across all of Scott's projects. On 25 Dec 2026 PR previews used them up and blocked live updates to all three sites, and no check here uses a preview. `vercel.json` allows deployments from `main` only: a branch deploys if any matching rule is true, so `main` still does. To look at a branch, build it and run `bun run --filter rollin-web preview`.
