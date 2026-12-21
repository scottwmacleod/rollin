# UI work

Read this before building or changing anything a user sees. The shared rules are in [`sm-conventions.md`](sm-conventions.md).

## Skills

Emil Kowalski's UI and animation skills ([emilkowalski/skills](https://github.com/emilkowalski/skills)) cover UI and motion work. Motion uses CSS or WAAPI only, never an animation library. A new UI library still needs Scott's yes, whatever `/pick-ui-library` suggests.

Run `/web-design-guidelines` on the changed UI files before opening a UI PR, and fix the findings that hold up. Where it disagrees with a product's own rules (sentence case, `and` over `&`, Australian English), the product's rules win.

Run `/prep-for-prod` (our own skill) before a launch or before merging a large UI branch.

## Where friction goes

AI makes it cheap to ship the first version that works. Keep it cheap for everything except the choices Scott lives with, and judge a new tool, skill or workflow by what it does for a product's output, not by how popular it is ([AI for UI mental models](https://aiforui.dev/mental-models), 2026-12-09).

- A change to a product's look or main flow: build two or three genuinely different versions first, following `.claude/skills/prototype/SKILL.md`, and say in the PR which versions you weighed and why this one won. Product questions still go to Scott.
- When Scott corrects a design, turn the correction into a rule with its reason, following `.claude/skills/learn-taste/SKILL.md`: a lint check where one can catch it, otherwise `DESIGN.md` if the product has one, otherwise the product's `CLAUDE.md`.
- Tooling, refactors, CI and fixes with one obvious answer get no extra steps.

## In the browser

Before building or changing UI (dialogs, popovers, motion, colour scheme, layout shift), read [`ui-browser-checks.md`](ui-browser-checks.md): the pinned agent-browser and Modern Web Guidance setup, and the browser evidence a UI PR must carry. Not for backend, CI or tooling work.
