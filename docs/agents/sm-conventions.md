# sm_ conventions

The rules the sm_ products share: scottmacleod.co, planning-poker and rollin. Each product keeps its own copy of this file. The rules came from sm-core, which was retired on 2026-11-28 (Scott). When a rule changes for every product, change it in all three in the same sitting. A product's `CLAUDE.md` adds what only applies to that product, and wins where the two differ.

Scott owns the suite and doesn't read code. Make technical decisions yourself and explain outcomes in plain English. Scott decides product questions. His priority across the suite is speed, smoothness and responsiveness.

## Definition of done

- The `check` script passes: `bun run check`. It runs the same gates as CI.
- A Bun product names its Bun in `package.json`'s `packageManager` (`"bun@1.5.0"`), and CI reads it from there. `vercel.json`'s install command repeats the version, because Vercel's build image has an older Bun. Commit `bun.lock`, not `package-lock.json`. Scripts call `bun` and `bun --bun x <tool>`, not `npm run`, `npx` or `node`. Unit tests run on `bun test --parallel`, and test files import from `vitest`, which Bun builds in. `bunfig.toml`'s `[test]` section sets the DOM environment and the mock and stub resets, rather than a setup file. Its `[install]` section sets `minimumReleaseAge = "3d"`, so `bun add` and `bun update` skip versions under three days old, which is when most hijacked releases get caught. Versions already in `bun.lock`, Dependabot's updates included, aren't affected.
- Every app uses the same script names: `dev`, `build`, `check`, `test`, `e2e`, plus `typecheck`, `lint` and `format`. A repo without one of these leaves it out rather than renaming another.
- TypeScript is the latest stable 7.x and extends `vendor/base/tooling/tsconfig.base.json`. Typecheck runs `bun check --no-script` (without `--no-script`, bun runs a `check` script instead of typechecking), with `tsc --noEmit` as the fallback.
- `bun lint` lints JavaScript and TypeScript. A product's `.oxlintrc.json` extends `vendor/base/tooling/oxlintrc.base.json`, which turns on every rule except those the lint-rules ADR in `docs/adr/` gives a reason for. Findings that predate a rule sit in `oxlint-suppressions.json`, which may only shrink; fix the code rather than adding to it (`--suppress-all` is for turning a new rule on, never for new code). Turn a rule off in the product's own `.oxlintrc.json` only with an ADR that says why.
- `bun fmt` formats everything, with the repo's `.oxfmtrc.json`. Biome runs `biome lint` for CSS and the few JavaScript rules `bun lint` lacks, from `vendor/base/tooling/biome.base.json`.

## Workflow

- Work on a branch and open a PR. Never commit to `main` (or `master`).
- Fill in the PR template. CI, build and tool changes include before and after numbers from real runs.
- PRs squash-merge automatically once the required check `ci` passes. Dependabot minor and patch updates do too; majors wait for Scott.
- To stop a PR merging on its own, label it `hold`. Auto-merge stays off while the label is on, and comes back when it is removed.
- A PR that changes the files deciding what may merge (`.github/`, `.claude/` settings and hooks, the Git hooks and other tooling in `vendor/base/tooling/`, `package.json`, lint configs and baselines, `REVIEW.md`, and the product's check scripts or frozen tests) gets `hold` automatically, so Scott looks before it merges. The list is `gate-paths` in `.github/workflows/auto-merge.yml`. Only Scott removes that label: Claude pushes as Scott, so without it Claude could loosen the checks on its own PRs.
- One small PR per change.
- Every behaviour change uses `/tdd`: a failing test comes first.
- The main flow for new work: `/grill-with-docs` to agree what to build (it keeps `CONTEXT.md` and `docs/adr/` current), then `/to-spec` and `/to-tickets` for anything bigger than one session, then `/implement` per ticket with `/clear` between tickets. Keep the grilling, spec and tickets in one unbroken context, and compact at a phase boundary rather than past about 150k tokens. A product's `docs/agents/implement.md` holds its `/implement` rules.
- `/improve-codebase-architecture` every few days on a product with real code (rollin, planning-poker). A candidate you pick goes into the main flow at `/grill-with-docs`.
- Git hooks are shell scripts in `vendor/base/tooling/hooks/`, installed by the `prepare` script, with nothing to install beyond Bun. Pre-commit runs `bun fmt --staged`, which formats the staged files and stages them again, then `bun lint --staged`, Biome and the no-comments check on those files. Lint only checks: `--fix` also rewrites every suppressed finding in a file it touches, so run `bun lint --fix <file>` yourself when you want a fix. A file with both staged and unstaged changes stops the commit: stage the rest or stash it. Pre-push runs the `pre-push` script where a product has one, otherwise `check`, the same gates as CI. Don't bypass them with `--no-verify`; if one fails, fix the cause. Keep the `format` and `lint` scripts accepting file paths. In Claude Code, `.claude/hooks/check-edit.sh` runs `bun lint`, Biome and the no-comments check on each file Claude edits and sends any failure back to fix straight away.

## After you open a PR

- Before you push, run `/code-review` on the branch and fix the findings that hold up. It reads `CLAUDE.md`.
- The `claude-review` workflow has a fresh Claude session review every push to a PR, on Scott's Max plan (the `CLAUDE_CODE_OAUTH_TOKEN` secret), following `REVIEW.md`. Each Important finding is an inline comment; nits (five at most) go in one summary comment. For now it runs comment-only: findings don't fail the check until Scott decides the review can gate merges (`BLOCK_ON_FINDINGS` in the workflow). Fix the Important findings anyway, or reply on the comment to say why it stands. The check fails if the token is missing. Dependabot PRs and drafts skip it.
- Look after the PR until it merges with the built-in `/steward <n>`: failing checks, merge conflicts and review comments. Follow [`looking-after-prs.md`](looking-after-prs.md), including when to stop and hand it back.
- The flow, in public and private repos alike: `/tdd` to build, commit, `/code-review`, `/pr` to write and open the PR, then `/steward <n>` to watch it until it merges. In a cloud session, subscribe to the PR's activity instead of `/steward`. Don't use `/ship`: it writes its own PR description instead of `/pr`'s, and in a public repo it commits nothing.
- When the same review comment turns up on two PRs, make it a rule in its own PR: shared rules here (in all three products), product rules in the product's `CLAUDE.md`, PR-handling rules in `looking-after-prs.md`. Delete a rule that stops earning its place.

## Ask Scott first

- Adding a third-party dependency.
- Anything that costs money, or needs a new account or secret.
- Changing a product's look: its `--sm-*` tokens, marks or logos in `vendor/base`. Each product owns its own look.
- Switching a tool (package manager, linter, formatter, typechecker). Prove it side by side on rollin first, on the same commit, and list anything the new tool misses.
- Facts on the site: names, job titles, descriptions and contact details.
- A one-way door: anything that can't be undone after merge, such as a data migration or a production setting.

## The base copy

- `vendor/base` holds the product's brand (`tokens.json`, `sm-core.css`, `sm-tailwind.css` and `logos/`) and the shared tooling: the TypeScript, lint and format configs, the git hooks, the no-comments check, the PostHog loader and `pins.json`. It started as a copy of sm-core; the product owns it now. Lint and format skip it.
- A product's own design tokens use its own prefix (`--rollin-*`) and never redefine an `--sm-*` value.

## CI

- One required check, named `ci`, built from the repo's own reusable workflows (`.github/workflows/reusable-*.yml`). Dependabot keeps the actions in them pinned and current.
- The full suite runs on every PR, with "branch must be up to date" on. A new commit cancels the run in progress.
- Budget: a result in under 2 minutes at the median and under 3 at p95. Each job has its own budget and fails when it runs over.
- Never get faster by hiding failures: no retries, no wider timeouts, no skipped tests, no `continue-on-error`. A check that needs a retry has a bug; find it.

## Tests

- Tests run in random order (`randomize = true` in `bunfig.toml`, or `sequence.shuffle: true` where Vitest remains), and each file gets a fresh global (`bun test --parallel`), so no test may depend on another running first.
- Each test file cleans up after itself: restore mocks (`vi.restoreAllMocks()`), switch fake timers back to real ones, unstub globals and environment variables (`vi.unstubAllGlobals()`, `vi.unstubAllEnvs()`), unmount what it rendered, and clear storage it wrote. Put the cleanup in `afterEach`, not at the end of a test, so it runs when the test fails.
- No module-level state that one test changes and another reads.
- Never commit `.only` or `.skip`.
- Accessibility (axe), contrast and Lighthouse checks guard what Scott can't check by reading code. Never weaken them to get a PR through.

## Writing

- Australian English (colour, organise, behaviour) in docs, PRs, issues and UI copy.
- No code comments. Put the reason in a name, a test, an ADR (`docs/adr/`) or the PR, and usage in the README. `vendor/base/tooling/lint/no-comments.mjs` fails on a new comment; its ratchet, `comments-baseline.json`, only goes down. After deleting comments, run it with `--update` and commit the baseline. `/delete-comment` clears a backlog; before deleting a comment, find out why it was written.
- Plain, direct sentences. Lead with the outcome. No filler, hype or em-dash chains.

## Claude Code settings

Each repo's `.claude/settings.json` keeps a deny list of destructive git and `gh` commands, and the `check-edit.sh` hook. They protect local sessions and single-repo cloud sessions. Threads in a claude.ai Project don't load them, so there the branch rules, `ci`, `claude-review` and the automatic `hold` are what stop a bad merge.

## Agent skills

Matt Pocock's skills come from the `mattpocock-skills` plugin, enabled in each repo's `.claude/settings.json`. The rest are installed per repo with `npx skills add`, so they land in `.claude/skills/` with versions in `skills-lock.json`. Update them with `npx skills update -p -y` in every product in the same sitting, so the copies don't drift.

### UI skills

Emil Kowalski's UI and animation skills ([emilkowalski/skills](https://github.com/emilkowalski/skills)) cover UI and motion work. Motion uses CSS or WAAPI only, never an animation library. A new UI library still needs Scott's yes, whatever `/pick-ui-library` suggests.

Run `/web-design-guidelines` on the changed UI files before opening a UI PR, and fix the findings that hold up. Where it disagrees with a product's own rules (sentence case, `and` over `&`, Australian English), the product's rules win.

Run `/prep-for-prod` (our own skill) before a launch or before merging a large UI branch.

### Where friction goes

AI makes it cheap to ship the first version that works. Keep it cheap for everything except the choices Scott lives with, and judge a new tool, skill or workflow by what it does for a product's output, not by how popular it is ([AI for UI mental models](https://aiforui.dev/mental-models), 2026-12-09).

- A change to a product's look or main flow: build two or three genuinely different versions first, following `.claude/skills/prototype/SKILL.md`, and say in the PR which versions you weighed and why this one won. Product questions still go to Scott.
- When Scott corrects a design, turn the correction into a rule with its reason, following `.claude/skills/learn-taste/SKILL.md`: a lint check where one can catch it, otherwise `DESIGN.md` if the product has one, otherwise the product's `CLAUDE.md`.
- Tooling, refactors, CI and fixes with one obvious answer get no extra steps.

### UI work in the browser

Before building or changing UI (dialogs, popovers, motion, colour scheme, layout shift), read [`ui-browser-checks.md`](ui-browser-checks.md): the pinned agent-browser and Modern Web Guidance setup, and the browser evidence a UI PR must carry. Not for backend, CI or tooling work.

### prune-tests

Before running `/prune-tests`, read [`prune-tests.md`](prune-tests.md) for its pin and guardrails. It runs once per product, never as a routine step.
