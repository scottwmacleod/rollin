# Rounded corners and button levels from UI SDK

Recorded on 2026-11-30. Scott wasn't sold on the square buttons, and chose a shadcn-like look built on UI SDK for all three sm_ products.

**Corners.** One setting, UI SDK's `--ui-radius` (6px), sets every corner. Controls (buttons, inputs, list rows, menu items) use `rounded-control`, which is `--ui-radius`. Surfaces that hold controls (dialogs, menus, the palette, notices) use `rounded-surface`, 4px more, so the inner corner sits evenly inside the outer one. Dice and badges in a roll are `rounded-full`. `scale.test.ts` fails on any other corner, and on any shadow: the look stays flat.

**Button levels.** `vendor/base/sm-ui.css` maps UI SDK's colour slots (`--ui-*`) onto the sm_ tokens and styles any `[data-slot="button"]` (and dialog and menu triggers) that carries a `data-variant`. The `Button` in `src/ui` sets it from its `variant` prop:

- `primary`: the lime fill. One per screen or dialog, for the action the screen exists for (Roll, Create, Save).
- `secondary`: a soft grey fill with no border, for ordinary actions.
- `outline`: a border and no fill, for controls that sit beside an input or show a choice (the keypad toggle, the character picker, preset chips).
- `ghost`: no fill until hover, for Cancel, Close, header shortcuts and per-row icons.
- `destructive`: a red tint, for the "Yes, delete" step of a confirm.

Sizes are `lg` (40px, the formula bar), `md` (36px), `sm` (32px) and the matching `icon` sizes. Below 768px or on a touch screen every one is at least 44px. A `Button` with no `variant` is unstyled, so list rows and keypad keys keep their own layout.

**Type.** Buttons, labels and menus are sentence case in Geist. Geist Mono is kept for what is code-like or numeric: formulas, dice, totals, the roll log and keypad keys.

**Layering.** `sm-ui.css` puts its rules in an `sm-ui` cascade layer below Tailwind's `utilities`, so a utility class on a button (a width, a margin) still wins.
