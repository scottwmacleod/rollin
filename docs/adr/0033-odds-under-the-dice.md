# Odds under the dice, off until asked for

Scott chose this on 27 Dec 2026, from three working prototypes. He wanted distribution graphs as an optional feature.

- An "Odds" button sits in the corner of the big roll. It starts off, and the choice is saved in settings and carried in a full backup.
- When it's on, a small bar chart under the dice shows how likely each total was, with the average and the share of rolls yours beat. Pointing at a bar, or tapping it, gives the chance of that total or more.
- One to three rolls get a chart each. With four or more, rolls of the same formula share one chart, so `6x 4d6dl1` marks its totals on a single chart. More than three different formulas say there are too many to show.
- Your bar is black, not the accent, because the accent already means a critical hit.
- The odds are worked out exactly (`packages/engine/src/odds.ts`), not by rolling thousands of times, so they never wobble. Ten or more dice that would take too long use a bell curve, which looks the same at that size. A few rolls have no odds and say so: exploding dice that keep or drop some (unless they compound), very large pools that keep or drop some, three to nine dice with hundreds of sides, and sums with around a hundred parts.
- A roll in the log keeps the values of the variables it used (`2d@size`), because the character's may have changed since. Older saved rolls with a variable inside the dice have no odds.
- The chart is one SVG inside the roll's tree item, so it can't take keyboard focus. The words under it carry the result for keyboard and screen reader users. The chance for each separate bar needs a pointer.
- A phone held sideways shows the words only, because there's no height for bars.

Rejected: a large chart in place of the dice, which hid them, and a chart that replaced the presets while typing, which said nothing about the result.
