# Git hooks run on Bun, without hk

Bun 1.5's `bun fmt --staged` and `bun lint --staged --fix` format and lint only the staged files and stage the fixes again, which is what hk was for. Scott chose on 19 Dec 2026 to try dropping hk on rollin first.

- `vendor/base/tooling/hooks/pre-commit` and `pre-push` are short shell scripts. `hk.pkl`, `sm.pkl`, the vendored `hk/Config.pkl` and `fallback.mjs` are gone.
- Before, a machine without hk (every cloud session) got a fallback that checked without fixing. Now every machine gets the same hook, and it fixes.
- A one-file commit's pre-commit takes about 0.4 s, against about 0.9 s for the commands hk ran (which linted the whole repo). With 20 staged files it is 0.5 s against 0.7 s.
- hk stashed unstaged changes. Bun instead stops when a file has both staged and unstaged changes, and names the file.
- When this holds up, planning-poker and scottmacleod.co follow, and `sm-conventions.md` changes in all three.
- 21 Dec 2026: pre-commit dropped `--fix` from `bun lint`. Bun applies every fixable finding in a staged file, including the ones `oxlint-suppressions.json` holds back, so a one-word change rewrote code nobody touched and broke the typecheck. Formatting still fixes; lint only checks.
- 22 Dec 2026: the no-comments check is gone (ADR-0021), so pre-commit runs formatting, `bun lint` and Biome.
- 25 Dec 2026: `check`, `lint`, `typecheck` and `pre-push` go through `vendor/base/tooling/run.mjs`, which does two things. It fetches the pinned Bun when the installed one is older: on Bun 1.4, `bun lint` and `bun check` run the package script of the same name, which called itself without end. It also remembers the exact files that passed `check`, so pushing those files skips the repeat. A passing `pre-push` doesn't count, because it picks browser tests from committed changes only. Any difference in the files runs everything, and CI always does.
- 25 Dec 2026, later: `test` and `format` go through `run.mjs` too. Run locally, `check` and `lint` first format the files and drop lint allowances nothing uses, then list only the findings on changed lines. The push hook doesn't tidy, because the commit being pushed wouldn't have the fix. CI never tidies, and reports every finding.
