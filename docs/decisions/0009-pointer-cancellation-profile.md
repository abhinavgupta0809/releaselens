# 0009: Pointer-cancellation profile (WCAG 2.5.2), reported as a failed check

Date: 2026-11-24 · Status: proposed (branch `feat/pointer-cancellation`) · Handoff task 2 · Research: `docs/research/accessibility-testing-research.md`

## Context

People with hand tremors often press the wrong control. WCAG 2.2 SC 2.5.2 (Pointer Cancellation, A) asks that a single-pointer action not run on the down-event, or that it can be aborted, for example by moving off before release. The handoff suggested recording this as evidence first, like target size. Abhinav chose a failed check instead, so that a PM sees it.

## Decisions

1. **Its own profile, `pointer_cancel`** ("Pointer slip-off · press, slide off and release before each click · 1280×960 · 100% zoom (WCAG 2.5.2 check)"). It has its own pair, with fresh fixture sessions per side, like every profile. A press that does act (placing an order) can never disturb the standard run.
2. **Probe, real mouse input only** (`packages/runner/src/pointer-cancel.ts`). For every `activate` step: wait as the standard profile does, scroll the target into view, rest the pointer at the release point, press at the target's centre, slide 40 px off (right, else left, below, above, whichever fits the viewport), and release there. `page.mouse` only. No script, no element `click`, `focus` or `dispatchEvent`, so the integrity guard passes unchanged.
3. **What counts as "the press acted"**: a main-frame navigation, a change in the page's accessibility tree, or a change in the target's checked state within 1.5 s. The shared read-only observer is `observe.ts`, also used by the keyboard profile now. The "before" snapshot is taken with the pointer already at the release point, so a hover tooltip on the control doesn't count (tested).
4. **Result.** If the press acted, the step fails with `pointer_not_cancellable` and the run maps to `finished`/`blocked`, so baseline-completed against candidate-blocked compares as `observed_regression`. "Blocked" means the profile's task (cancel the mis-press, then click) couldn't be carried out. The PM wording says the action *happened*, and names only the phase the probe saw (below). The impact sentence cites WCAG 2.5.2 and says this is "not a study with people who have tremors". If nothing happened, a normal click follows and the step passes. If no release point fits on screen, no probe is recorded and the normal click runs. That is a coverage gap, visible as a missing `pointerCancellation`.
5. **Evidence.** `StepObservation.pointerCancellation` = press point, release point, effect. It is shown under "For engineers" and in the AI's observation text.
6. **Seeded defect `cand-06`.** A native `<button type="submit">` that also calls `requestSubmit()` on `pointerdown`, once, and swallows the click that follows. A mouse click and Enter both still complete the order, so standard and keyboard pass and only `pointer_cancel` fails. It's not part of EVALUATION_PLAN's original 24 cases. It goes in the development split, with a draft gold label (`accessibility_change`, `degraded`).
7. **Migration.** New enum values and an optional field are additive, so `schemaVersion` stays 1.

8. **Two phases (amended 2026-11-24, same day).** The first version observed press, slide and release as one action, but the PM headline said the button "acted on the press". That was more than the probe could tell. A Haiku explanation in the v4 batch called it "on release". The probe now observes press-and-slide first (700 ms), then the release outside the control, and records `actedOn: press | release_outside`. The wording follows it: "acted as soon as it was pressed, before the pointer was released", or "acted when the pointer was released, even though it had slid off the control first". With no phase recorded, it says "still acted, even though the pointer slid off it before release". cand-06 is `press`; a document-level pointerup handler is `release_outside` (tested). An effect that starts more than 700 ms after the press is attributed to the release.

## Not covered

- Only `activate` steps are probed. Text entry and drags are not.
- A control that acts on an up-event *anywhere* (outside it) also fails. That's correct for 2.5.2, which needs an abort mechanism, but such controls are rare and have no seeded case.
- The 2.5.2 exceptions (essential down-event actions, like a piano key) need human judgement and aren't evaluated.
- No claim about tremor users' experience. This is what a browser saw.

## Evidence

From 2026-11-24, Node 25.8.2, Chromium from Playwright 1.64.1: the baseline completes, with every activate step's probe effect `none`. cand-06 completes in standard and keyboard, and fails at `submit` under `pointer_cancel` with effect `navigation`, `actedOn: press`. A hover tooltip isn't an effect; a checkbox that toggles on press is (`state_change`). `pnpm test` 302 passed; `pnpm test:e2e` 11 passed, including cand-06 standard + slip-off in the UI.
