# One big roll, a feed beside it and no sidebar

Scott chose this layout on 26 Dec 2026, from six working prototypes. His concern was wasted space and gaps around the sidebar. He wanted the latest roll to stand out and still to see his history.

- The latest roll takes about two thirds of the screen, with drawn dice and a large total. The rolls before it sit in a feed on the right. The feed is at most 416px wide, because its lines are short. On an upright phone the feed is above the big roll, so the roll stays near the thumb.
- Clicking a roll in the feed, or pressing Enter on it, makes it big again. "Back to latest", or a new roll, returns to the latest. The picked roll is shown outside the tree, so the tree always holds each roll once.
- One row above the formula box holds the presets, each with its formula, then "New preset" and the character's variables. Below 768px the row scrolls sideways, and it hides when it has nothing to show.
- There is no sidebar at any width. Characters, variables and presets are edited in the panel that opens from the character button, which used to be for small screens only. One layout replaces two.
- A critical hit, or a natural 20, fills the whole roll area with the accent. A critical miss, or a natural 1, gives it an accent outline. Neither happens when more than three rolls came at once, because the colour would say nothing about the rest. If a hit and a miss come together, the hit sets the colour and each roll keeps its own badge.
- Dice are drawn by shape: d4, d6, d8, d10, d12, d20 and d100. Other sizes get a plain box. A die is never under 24px or its number under 12px. If a roll doesn't fit, `useFitText.ts` shrinks it in steps, and past that the big roll scrolls, with the same edge fade as the feed. It measures with animations at their end, because the critical hit stamp starts larger and made the whole roll shrink. Each size it tries lays the roll out again, so it tries the largest, then the smallest, and only looks between them if the smallest fits. More than 18 rolls at once always scroll, so they go straight to the smallest size, the ones near the top are drawn first and the browser skips the ones out of view. Before that, `100x 4d6` took 1.8 seconds to show on a slowed-down phone screen, against 0.1 now.
- A picked roll holds the same words as the log, so it is left out of session recordings in the same way (`analytics.ts`).

Rejected: a full-width band with rolls in tiles below, one feed with the big roll at its foot, and a chart of how good each roll was. Charts may return as an option.
