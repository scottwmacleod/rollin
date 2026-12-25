# rollin

Dice roller for tabletop RPGs, live at rollin.scottmacleod.co. A TypeScript dice engine (`packages/engine`) and a React web app (`apps/web`) on Vercel. Domain terms are in `CONTEXT.md`, and past decisions are in `docs/adr/`.

Scott owns this and doesn't read code. Make technical decisions yourself and explain outcomes in plain English; Scott decides product questions. Speed, smoothness and responsiveness come first.

## Working here

- Done means `bun run check` passes. Use Bun, not npm or npx. In a cloud session the browser tests find the container's headless shell themselves; set `PW_CHROMIUM_PATH` only to use a different browser.
- Work on a branch and open a PR with the template filled in. It merges itself once `ci` passes, and merging to `main` deploys to production.
- The `hold` label stops a PR merging. PRs that change what may merge get it automatically, and only Scott removes it.
- The automatic checks stand in for Scott reading code. Never get one green by skipping a test, adding a retry, widening a timeout, adding a lint suppression or weakening an accessibility or speed check.
- Australian English in docs, PRs and UI copy.

## Ask Scott first

- A new dependency, or anything that costs money or needs an account or secret.
- A change to the product's look.
- A change to `.github/workflows/`.
- Anything that can't be undone after merge.

## Traps

- The parity fixtures in `packages/engine/fixtures/parity` are frozen. A change that alters one changes how dice roll.
- Bun resolves `./foo` to `Foo.tsx` when both `foo.ts` and `Foo.tsx` exist, so import that module with its `.ts` extension.
- `bun lint --no-script --fix` also rewrites old findings held in `oxlint-suppressions.json`, so check its diff.
- When no size step fits, name it in `ui/tokens.json` and map it in `apps/web/src/index.css` rather than using an arbitrary value. Spacing, text sizes and colours are fixed by `scale.test.ts`.
- Add a file to the list in `apps/web/scripts/e2e-select.ts` only if the built app can't load it. Listed files skip the browser tests before a push.
- To test in a browser, run `bun run build && bun run --filter rollin-web preview`.
