# Build, offline worker and e2e test rules

Recorded on 2026-11-21 from the code comments they replace.

**Test-only dice.** e2e tests run against a test build (`vite build --mode e2e`) served by `vite preview`, where a test can script the dice through `window.__rollinDice`. The production build drops that branch, and `apps/web/scripts/check-no-test-hooks.mjs` fails the build if it reached the bundle.

**No retries, random order.** Playwright runs with `retries: 0`, because a test that needs a retry has a bug (sm_ conventions). Vitest runs in random order so no test leans on another running first.

**Wait on state, not time.** Saves run in the background, so a test waits for the saved value before it reloads or goes offline, as a person would. Axe runs wait for finite animations, such as a new roll's 150ms fade, so colours are read at rest. The layout-shift check counts only vertical moves of more than a few pixels in a side panel; a font swap's pixel nudge is tracked separately, since the font stacks come from sm-core.

**Phones.** Phone projects run on Chromium with each phone's screen, touch and user agent, so CI needs no WebKit download. The iPhone's own browser engine isn't covered.

**Generated copies.** `apps/web/scripts/copy-tokens.mjs` copies `ui/tokens.css` and the rollin marks from the sm-core copy into the app before dev and build, so each has one source. The copies are gitignored; never hand-edit them.

**Offline worker.** After the build, `apps/web/scripts/pwa.ts` writes `sw.js`, which precaches every file the build emitted, so the app loads and rolls offline after one visit. It skips source maps and the share image. The cache name carries a hash of the built files and of the response headers in `vercel.json`, so a change to either makes a new worker. The headers count because the cache keeps each page with the headers it came with, so a security header change needs a new worker to reach returning players. The worker fetches the page past the browser's own cache, because Vercel's "not modified" reply leaves those headers out. A new worker waits until the player chooses to reload (the page sends `SKIP_WAITING`), never swapping mid-session. PostHog's proxy (`/_sm/`) always goes to the network. Module scripts are fetched with CORS, so cached copies ignore `Vary: Origin`.

**Worker blocked in tests (2026-12-25).** Playwright blocks the offline worker except in `offline.spec.ts`, because each test otherwise downloads the whole app a second time. A new test that needs the worker sets `test.use({ serviceWorkers: "allow" })`.

**Build details.** The build doesn't stamp the commit (changed on 2026-12-24). A stamp made every deploy a new version, so a docs-only merge showed returning players the update prompt and downloaded the app again. An error report gives the name of the main script instead, such as `index-D1dbPu-x.js`. Its hash changes with any of the app's scripts, and it comes from the running copy, so it's right offline and after a newer deploy. To find the code behind a report, build the commits that were live around the report's time and look for that file name in `apps/web/dist/assets`; several commits share a name when they ship the same scripts. A CSS-only change keeps the name. An e2e test builds with a known commit and fails if it reaches the built files. Source maps are public (the repo is public) so PostHog shows readable stack traces.

**Showing the page as soon as it's ready in Safari.** Safari's engine keeps a page blank until it holds over 200 characters or a graphic over 32 by 32 pixels, or until every script, style sheet and font has finished, analytics included (`checkAndDispatchDidReachVisuallyNonEmptyState` in WebKit's `LocalFrameView.cpp`). The loading screen is shorter than that, so a slow analytics script hid it and then the app. So the body starts with an empty 40 by 40 graphic, which nobody sees and screen readers skip (2026-12-26). Our checks only run Chromium, which doesn't wait, so a test holds the graphic in place.
