# Review instructions

Failure here means a roll gives a wrong or biased result, or the result on screen doesn't match what was rolled. That's always Important.

- Important: anything that fails as above, a bug a player would hit, or a clear break of a rule in `CLAUDE.md` or `docs/agents/sm-conventions.md`. Quote the rule.
- A claim about behaviour needs a file and a line as evidence.
- If a bug is part of a pattern, say so, so every case gets fixed.
- When `packages/engine` changes, check that no file in `packages/engine/fixtures/parity` changed; a change there changes the engine's behaviour.
- When a file under `apps/web/src` imports `@ui-sdk/*` outside `apps/web/src/ui`, flag it.
- Skip `bun.lock`, generated files and anything CI already checks.
- Style, naming and wording are a Nit. Report five of those at most.
