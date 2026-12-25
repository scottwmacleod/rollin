# Lint rules turned off, and why

The sm_ conventions ask for a reason for every lint rule a product turns off, recorded in an ADR. These are rollin's. Recorded on 2026-11-21 from the config comments they replace, and moved to `bun lint` names when it replaced Biome for JavaScript (ADR-0023). They are in `.oxlintrc.json`.

- **`react/no-array-index-key`** (was Biome's `suspicious/noArrayIndexKey`): every keyed list is a fixed, ordered rendering of one roll or one tree level, so the index is the identity. A content key would collide on repeated dice or terms.
- **`jsx-a11y/prefer-tag-over-role`** (was `a11y/useSemanticElements`): `role="group"` divs avoid `fieldset`'s default border, padding and legend layout. #362 tracks switching to `fieldset` with those defaults reset.
- **In `apps/web/src/FormulaCompletion.tsx` only: `jsx-a11y/no-noninteractive-element-to-interactive-role`, `jsx-a11y/interactive-supports-focus`, `jsx-a11y/click-events-have-key-events`** (were `a11y/noNoninteractiveElementToInteractiveRole`, `a11y/useFocusableInteractive`, `a11y/useKeyWithClickEvents`): the formula completion list is a combobox listbox driven by `aria-activedescendant` from the input. Focus stays in the input, so the options must not be focusable or take keys. They were off everywhere until #363.
- **`vitest/consistent-test-filename` and `vitest/prefer-importing-vitest-globals` in `apps/web/e2e`**: those are Playwright tests. They end in `.spec.ts` and import `test` and `expect` from `@playwright/test`.
