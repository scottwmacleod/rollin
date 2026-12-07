# Space Grotesk and the line mark

Scott chose a new identity for all three sm_ products on 2026-12-07: lower-case letters in Space Grotesk 700 with a coloured line running out of the foot of the last stroke. scottmacleod.co is `sm`, rollin is `r` and planning poker is `p`, each with its own accent (rollin teal, poker violet, the site signal pink). The header wordmark is `rollin` with the teal line running out of the n.

Space Grotesk replaces Bricolage Grotesque and Figtree for both headings and text, so rollin has one sans family. Spline Sans Mono stays for formulas, dice and the roll log. Space Grotesk stops at weight 700, so the extra bold steps (800) become bold (700) in `tokens.json`, `sm-core.css` and `sm-tailwind.css`, and the weights test allows 400, 600 and 700.

The icons in `vendor/base/logos` come from `gen.py` in the project files (`logo/restart/rollout/`), which outlines Space Grotesk and measures each stem so the line matches the letter's weight. Supersedes the type section of ADR-0026.
