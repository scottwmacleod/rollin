# The Rules sheet look

Recorded on 2026-12-01. Scott chose one shared design system for the three sm_ products, called Rules sheet, from a set of mock-ups. It replaces the type and colour parts of ADR-0018 and ADR-0025; their rules on motion, layout shift, corners for controls and button levels still hold.

**Shared core.** Fonts, neutrals, type scale, spacing, corners, motion, focus, buttons, inputs and status colours are the same in rollin, planning-poker and scottmacleod.co. Each product keeps its own accent (rollin is teal), its layout and one signature element.

**Type.** Bricolage Grotesque for headings, dialog titles and the wordmark. Figtree for everything else people read. Spline Sans Mono only for data: formulas, dice, totals and keypad keys. The build preloads the Figtree file, as it did Geist.

**Ground.** A flat sage table with no dot grid. Lists use dashed rules between rows. Still no shadows.

**Game pieces.** Things you can pick up in a game (the roll total, keypad keys, dialogs) are drawn with a 1.5px ink outline and a 12px corner: `.sm-piece` and `.sm-outline` in `vendor/base/sm-core.css`. A critical hit fills its total with the accent and a miss turns its outline red, in place of the old left edge stripe.
