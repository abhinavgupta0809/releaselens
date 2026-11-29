# 0013: Walk-through redesign

Date: 2026-11-29 · Status: built on `feat/demo-scenarios` at the owner's request

## Why

The owner's feedback: the prototypes couldn't be seen, old flow and new flow had to be visible, the point (AI can compare HTML, CSS and API; a regression test is a different question) had to be visible, and a newcomer wouldn't understand it. Asked for a redesign following Nielsen's heuristics.

## Decisions

1. **One path in four named steps:** Try both versions → See the code difference → Test it like people → Decide. The result page is step 4 of the same path.
2. **Clickable HTML/CSS prototypes** (replaced the preview servers the same day). `scripts/build-prototypes.ts` writes each version's pages as plain files in `apps/web/public/prototypes/`: the store's own HTML and CSS, with forms and links pointed at the next page. They need no server, so they also work in an app that was already running. Tests check that every link resolves and that each version's styles and last control equal the real app's. They run in sandboxed frames, can't affect a test run, and are used on the start page, in step 1, and in the result ("Click through it yourself", kept apart from "What the test saw"). Simplifications: adding the same product twice shows one, and nothing is sent anywhere.
3. **Old flow / new flow filmstrips and code differences** are captured from the running apps by `scripts/capture-prototypes.ts`. A screen nobody reached with a mouse is recorded as not reached, never drawn. The captured files aren't read by the API, runner or model.
4. **The start page shows Shop A and C** as a worked example (CSS +8 vs +7 lines, no HTML or API change; one blocks phone-sized users). This replaces decision 0012's "no UI text names the defect" for that one example. Don't use the shop in a pilot; use the clinic or event.
5. **Wording limit.** The code step says the *difference doesn't say* who gets stuck. It doesn't say nobody could work it out by reading the code.
6. Ports are movable by environment variable; end-to-end tests use their own, so they no longer collide with a running demo.

## Nielsen's heuristics, and where each one is met

| Heuristic | In the interface |
|---|---|
| 1 Visibility of status | Four-step bar; per-person progress while the test runs; saved-revision message |
| 2 Match with the real world | "Live today" and "Next release"; people instead of profiles; "can't buy a bag" |
| 3 Control and freedom | Back at every step, Start over per prototype, Cancel the test, switch release anywhere |
| 4 Consistency | Old and new keep one name and colour on every page; one icon set; one button style |
| 5 Error prevention | Run is disabled with a reason until a person is chosen; your own app starts with one check |
| 6 Recognition over recall | Both versions side by side; release switcher and steps always on screen |
| 7 Flexibility | Direct links to any step; "Your own app" and test cases for repeat users |
| 8 Minimalist | Technical labels, code lines and per-step tables are folded; result leads with one sentence |
| 9 Error recovery | Messages say what happened and what to do (test didn't start, bad link) |
| 10 Help | Help page defines every term in plain words, linked from the start page |

This table is our own assessment, not a usability study.
