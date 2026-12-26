# Components are shadcn/ui on its UI SDK base

Scott asked on 2026-12-06 to use shadcn/ui's new UI SDK base in scottmacleod.co, rollin and planning-poker.

## What changed

- `components.json` sets rollin up as a shadcn project on the `ui-sdk-nova` style.
- `apps/web/src/ui/variants.ts` declares `buttonVariants` with `class-variance-authority`, as shadcn components do, and exports `cn`. `Button` and the two icon menu triggers take their look from it.
- `vendor/base/sm-ui.css` styles the `cn-button`, `cn-button-variant-*` and `cn-button-size-*` classes instead of `data-variant` and `data-size` attributes. shadcn's ui-sdk styles use the same `cn-*` class names. The rules themselves didn't change, and screenshots of main and this change are pixel-identical in light, dark and on a phone.

## What stays rollin's own

- UI SDK is on the latest release, 0.1.0-beta.24 (it was beta.2 when this ADR was first written). The upgrade added about 13 kB of gzipped JavaScript (187.2 to 200.1 kB across `dist`). Scott wants the latest versions and doesn't want the size limit to block that (2026-12-06), so the JS limit in `ci.yml` went from 190 to 210 kB.
- `cn` is `cva`'s `cx`, without `tailwind-merge`, to keep the bundle small.
- `readyPopups` makes one closed tooltip as the app starts (2026-12-25). UI SDK leaves its page-wide popup styles until a tooltip or menu is first used, and writing them then restyled the whole roll log. A tooltip given `open` does that set-up straight away. It has no elements, so nothing is shown or announced.
- `Dialog` is wrapped in `ui/dialog.ts`, so that opening one doesn't restyle the whole roll log (2026-12-26). ADR-0015 says how the log is kept out of reach instead.
- The variants stay in CSS rather than Tailwind classes, because the button's transitions mix durations and `@shadcn/lint` forbids arbitrary values.

## Cost

`class-variance-authority` 0.7.1 is the only new dependency: about 0.5 kB of gzipped JavaScript (191.2 to 191.6 kB across `dist`).
