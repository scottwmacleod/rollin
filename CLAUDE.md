@docs/agents/sm-conventions.md

# rollin

Dice roller for tabletop RPGs: a TypeScript dice engine in `packages/engine` and a React web app in `apps/web`, live at rollin.scottmacleod.co (ADR-0008, ADR-0009). Domain terms are in `CONTEXT.md`.

The rules every sm_ repo shares are in [`docs/agents/sm-conventions.md`](docs/agents/sm-conventions.md): definition of done, workflow, what to ask Scott first, the base copy, CI, tests, writing and agent skills. This file adds what only applies to rollin, and wins where the two differ.

## Definition of done

`bun run check` passes (`just check` runs the same): the design-token drift check, typecheck, `bun lint`, Biome (CSS), `bun fmt`, `bun test` and Playwright with axe. It's the one command to check your own PR, and takes about 1.5 minutes locally, most of it the 155 browser tests. In a cloud session, set `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium` first. Only `apps/web/src/ui` may import `@ui-sdk/*`; `no-restricted-imports` in `.oxlintrc.json` enforces it. The parity fixtures in `packages/engine/fixtures/parity` are frozen; a change that alters one is a change to the engine's behaviour.

`bun lint` also loads `@shadcn/lint` for Tailwind classes: unknown classes, raw palette colours and arbitrary values fail. When no scale step fits, name the size in `ui/tokens.json` and map it in `@theme inline` in `apps/web/src/index.css`; don't allow-list it.

Test files import from `vitest`, which Bun builds in; `bunfig.toml` restores mocks, stubbed globals and environment variables before each test, and `test/vitest.d.ts` loads the Bun and `vitest` types. Bun resolves `./foo` to `foo.tsx` when `Foo.tsx` sits beside `foo.ts`, so import such a module with its `.ts` extension.

One scale (`apps/web/src/scale.test.ts`): margins, padding, gaps and offsets use only the `space-1` to `space-8` tokens; text is `text-xs`, `text-sm`, `text-base` or `text-2xl` (12, 14, 16, 24px); the theme has five colours (`ground`, `ink`, `ink-muted`, `line`, `signal-ink`), with hovers, tints and control borders as opacity steps of them. The wordmark keeps its logo vermilion.

Space Grotesk and Spline Sans Mono load as a small core file (ASCII and typographic punctuation, preloaded) plus the full fontsource file behind `unicode-range` for anything else a player types. `apps/web/src/fonts.test.ts` checks the split and the core's coverage.

The weekly `tsc fallback` workflow runs `bun run typecheck:tsc`, so a gap between `bun check` and `tsc` shows up.

Colour, type, spacing, radius and motion come from the sm-core copy (`vendor/base/sm-core.css` and `sm-tailwind.css`). Only rollin's own sizes live in `ui/tokens.json`, which generates `--rollin-*` variables in `ui/tokens.css`; `bun run tokens:check` fails if they drift.

Git hooks are plain shell scripts in `vendor/base/tooling/hooks/`, with no hk (Scott, 19 Dec 2026: rollin trials this before the other products; it wins over the hk line in `sm-conventions.md`). Pre-commit runs `bun fmt --staged`, which formats and stages again only the staged files, then `bun lint --staged`, Biome and the no-comments check on them. Lint only checks: `--fix` also rewrites every suppressed finding in a file it touches, so run `bun lint --fix <file>` yourself when you want a fix (`apps/web/scripts/pre-commit.test.ts`). A file with both staged and unstaged changes stops the commit: stage the rest or stash it. `--pass-on-unpruned-suppressions` lets a commit through when a suppression belongs to a file outside it; the full `bun run lint` still fails on one.

Pre-push runs `check` with one change: `e2e:changed` runs only the browser tests a push can reach. A change to any file outside the list in `apps/web/scripts/e2e-select.ts` (docs, CI config, unit tests, lint config) runs every browser test; a change to spec files only runs those specs; a push of only listed files runs none. Anything not on the list counts as reaching the app, so add to it only files the built app can't load. CI always runs every browser test.

## Merging

PRs auto-merge through `.github/workflows/auto-merge.yml` once `ci` passes. A PR labelled `hold` waits for a human; the implement loop uses that label for its human stop.

## Agent skills

### Issue tracker

GitHub Issues for `scottwmacleod/rollin`, via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` plus `docs/adr/` at the root. See `docs/agents/domain.md`.

### Implement loop

Repo rules for `/implement`: queue, branch, PR and merge mechanics, limits, and human-stop triggers. See `docs/agents/implement.md`.

### Browser checks

The setup is in `docs/agents/ui-browser-checks.md`. In rollin, `bun run build && bun run --filter rollin-web preview` serves the built app on port 4173.

### shadcn MCP

`.mcp.json` runs the shadcn MCP (pinned in its args), so Claude can search the shadcn registry and read its components and examples as a reference. The UI is shadcn/ui on its UI SDK base (ADR-0027): `components.json` records the `ui-sdk-nova` style, `apps/web/src/ui/variants.ts` holds `buttonVariants` (cva) and `cn`, and the `cn-button-*` classes they emit are styled in `vendor/base/sm-ui.css`, as shadcn's own styles do. A new component comes from shadcn's ui-sdk base (`shadcn add`, or in a cloud session, where `ui.shadcn.com` is blocked, copied from `apps/v4/registry/bases/ui-sdk/ui/` in `shadcn-ui/ui`), restyled with rollin's tokens. Never run the MCP's init command. Searches need the registry named, as in `registries: ["@shadcn"]`. Bump the pin by hand when a newer shadcn is wanted.
