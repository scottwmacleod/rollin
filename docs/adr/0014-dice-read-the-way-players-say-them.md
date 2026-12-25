# Dice read the way players say them

Recorded on 2026-11-21 from the code comments they replace.

**Fair dice.** The web app draws dice from `crypto.getRandomValues` ([ADR-0003](0003-library-core-with-injected-rng.md)). A plain `value % sides` favours low faces whenever `sides` doesn't divide 2^32, so `apps/web/src/dice.ts` throws away draws in the uneven tail and draws again.

The random numbers are fetched 256 at a time and each is used once, in order (2026-12-24). One call per die was most of the work of rolling thousands of dice. The way a number becomes a face hasn't changed. The unused numbers live only in the page's memory. Reloading, duplicating or restoring a tab starts a new page with a new batch. Going back to a page the browser kept carries on where the batch stopped. Neither repeats a number.

**Explosions.** The engine marks the extra die an explosion added as `exploded`. The roll line marks the die that exploded instead (the 6 of `2d6!`), because that's how players say it; the extra die follows it and counts like any other. A compounded die (`!!`) exploded when it holds more than one roll (`apps/web/src/breakdown.ts`).

**Attacks and damage.** Under a game system, a d20 check is only an attack when damage follows it before the next check, or when it's marked `atk`. Only an attack can crit. A lone check, such as a skill check or a save, gets no verdict, though its die is still natural. Pairing starts over for each `Nx` repeat. With no game system every roll stands alone (`packages/engine/src/index.ts`).
