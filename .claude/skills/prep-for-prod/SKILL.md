---
name: prep-for-prod
description: Get an app or branch ready for production with one find-and-fix pass over performance, accessibility, touch devices, empty states and share (OG) images. Use before a launch, before merging a large UI branch, or when asked to prep something for prod.
---

# Prep for prod

One pass over five areas. In each area, look at the real built app, write down every gap with its evidence, fix the gaps that have one obvious answer, and report the rest. The goal is an app a stranger can open on any device, with any input, at any data size, and have it work and look intended.

The repo's own rules win over this skill: read `CLAUDE.md` and any `DESIGN.md` or `PRODUCT.md` first.

## Scope

- No target named: the whole app, every route.
- A branch named: what the diff touches, plus every page that renders it.

## Set up

1. Build for production and serve the build. Never judge speed, layout or metadata on a dev server.
2. List every route, and for each one every state worth seeing: first visit with no data, loading, loaded, many items, error, offline or disconnected, and any dialog or menu open. This list drives the rest of the pass.
3. Record a baseline: first-load JavaScript and CSS (gzipped) per route, and a mobile Lighthouse run on the main route (LCP, CLS, TBT and the four category scores).
4. Keep a gap list as you go: area, route and state, what's wrong, evidence, and whether you fixed it or left it.

Other skills go deeper on one area; reach for them when an area turns up a lot: `/fix-layout-shift`, `/mobile-native`, `/break-ui`, `/web-design-guidelines`, `/interrupt-ui`.

## 1. Performance

Look for:

- JavaScript or CSS on first load that the first screen doesn't use. Load it on demand instead.
- Fonts: self-hosted, subset, `font-display: swap` or `optional`, and only the files the first screen needs preloaded.
- Images: explicit `width` and `height` (or `aspect-ratio`), a modern format, `loading="lazy"` below the fold, and `fetchpriority="high"` on the LCP image only.
- Third-party scripts: deferred and low priority, never blocking render.
- Caching: hashed assets served `immutable` with a long max-age; HTML revalidated.
- Layout shift: measure CLS with throttled CPU and network. Late content (fonts, data, images, banners) must land in space already reserved.
- Responsiveness: no long task on the main interactions (typing, pressing the primary button). Work that can wait goes after paint.
- Requests: no waterfall where the first screen waits on one request to start the next.

Done when every route's first load is measured, nothing unused ships on the first screen, and CLS on the main flow is under 0.1 on a throttled run.

## 2. Accessibility

Look for:

- axe violations on every route and state from the list, in light and dark.
- Keyboard only: every control reachable in a sensible order, a visible focus ring, Escape closes overlays, and focus returns to what opened them.
- Names: each icon-only button has an accessible name, each input has a label, the page has one `h1`, landmarks, and `lang` on `<html>`.
- Results that arrive without a page load (a roll, a vote, a saved form) are announced through a live region.
- Contrast: 4.5:1 for body text, 3:1 for large text, icons, control borders and the focus ring, in both themes.
- `prefers-reduced-motion`: motion that moves or scales things is removed or swapped for a fade.
- 200% zoom and a 320px wide window: no sideways scroll, no clipped or overlapping text.

Done when axe is clean on every state, the main flow works by keyboard alone, and nothing breaks at 320px.

## 3. Touch devices

Test at 390 by 844 with touch on (Playwright `hasTouch` and `isMobile`, or a real phone).

Look for:

- A viewport meta tag without `maximum-scale` or `user-scalable=no`.
- Tap targets at least 44 by 44 px (24 px is the hard floor), with space between neighbours.
- Hover effects that stick after a tap. Put them behind `@media (hover: hover) and (pointer: fine)`. Nothing may be reachable only by hover.
- Text inputs under 16px, which make iOS zoom on focus.
- Wrong keyboards: set `type`, `inputmode`, `enterkeyhint` and `autocomplete` to fit each field.
- No press feedback: controls need an `:active` state, and `touch-action: manipulation` to drop the double-tap delay.
- Fixed bars under a notch or home indicator: use `env(safe-area-inset-*)` with `viewport-fit=cover`.
- `100vh` on full-height layouts. Use `100dvh` or `100svh`.
- The on-screen keyboard covering the focused input or the primary action.

Done when the main flow works start to finish by touch on a phone-sized screen, with nothing hidden, zoomed or stuck.

## 4. Empty states

Go through each state on the list and check what a person sees.

Look for:

- First visit with no data: the screen says what will appear here and how to start, with the main action in reach. No blank panel.
- Leaks from code: `undefined`, `NaN`, `null`, `[object Object]`, an empty table header, or "0 results" with no way forward.
- Loading: holds the final size, and doesn't flash for loads under about 300ms.
- Errors and disconnects: say what happened and what to do next in plain words, keep what the person typed, and recover without a reload where possible.
- A 404 page that matches the app and links home.
- Edges of the data: one item, a hundred items, a very long name or an unbroken string. Text wraps or truncates with the full value still reachable.

Done when every state on the list has been seen, and each one tells the person where they are and what to do.

## 5. Share images and metadata

Check every public page's HTML as a crawler sees it (fetch it, don't read the source).

Look for:

- `<title>`, a meta description and a canonical URL.
- `og:title`, `og:description`, `og:url`, `og:type`, `og:image` with its `width`, `height` and `alt`, and `twitter:card` set to `summary_large_image`.
- The image: 1200 by 630, PNG or JPEG, under about 300 KB, with its text readable at thumbnail size and clear of the edges.
- An absolute `https` image URL on the production host that returns 200 with an image content type and no login.
- Icons: an SVG favicon, a 32px PNG or ICO fallback, a 180px `apple-touch-icon`, and a web manifest with icons and `theme_color`.
- Copy: titles, descriptions and image text reuse wording the app already has. Never invent a claim or a fact.

Done when each public page has the full set and the image URL resolves.

## Fix

- Fix every gap with one obvious answer, following the repo's workflow: a failing test first for a change in behaviour, and a check that keeps the fix in place where one can catch it.
- Leave for the owner, with the evidence: a change to the look or brand, new wording or facts, a new dependency, and anything in production settings, DNS, environment variables or billing.
- One PR per app. Commit by area so each fix reads on its own.

## Report

End with a table in the PR: area, finding, fixed or left, and evidence (before and after numbers where there are numbers). List what you left and why, and say which areas were already in good shape.
