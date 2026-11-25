# 0007 — Keyboard profile: real Tab traversal, Enter/Space activation, focus evidence

Date: 2026-11-24 · Status: proposed (branch `feat/keyboard`, not merged) · Backlog: P1-02, plus a target-size measurement for tremor users (not a backlog item)

## Context

The PM asked about people who are blind or have low vision and people with hand tremors. Keyboard-only operation serves screen-reader users, switch users and many people with tremors, so P1-02 comes next. CLAUDE.md and BUILD_PLAN §8.3 rule out `locator.focus()`, `locator.click()`, programmatic value assignment and JavaScript activation in a keyboard run. An existing guard (`apps/api/test/integrity.test.ts`) also limits runner `page.evaluate` to the read-only `measure` helper.

## Decisions

1. **Profile.** `keyboard` is a new `ProfileId`: `verification: 'verified'`, 1280×960, 100% zoom, `input: 'keyboard'` on the runner's profile definition. Label: "Keyboard only · Tab to reach, Enter/Space to activate · 1280×960 viewport · 100% zoom (not a screen-reader test)". `RequestedProfilesSchema` now allows up to 4 profiles, so all of them can be requested together.
2. **Reaching a target** (`packages/runner/src/keyboard.ts`). The executor first waits read-only for exactly one visible, enabled target, using the same missing, hidden, ambiguous and disabled classification as the pointer path. It then presses **Tab** until the target matches `:focus`, at most 80 times. Tab order wraps, so forward traversal from any start covers the whole tab order. It stops when the target holds focus (`reached`), when focus returns to its first stop (`cycle`, which means every reachable stop was seen), or when the budget runs out (`budget`). Shift+Tab is in the contract (`direction: 'backward'`, `key: 'Shift+Tab'`) but not used. Forward traversal with wrap is complete, and choosing a direction would need the DOM order, which needs `page.evaluate`.
3. **Activation.** Role `button` or `link` uses Enter, and `checkbox` uses Space. For label and test-ID targets, the role comes from intersecting the target with Playwright's `getByRole`. Any other role (heading, textbox, alert, status, or none) gets `unsupported_action`. That step stays `not_executed`, the attempt is `unsupported`/`inconclusive`, and there's no pointer fallback. After the key press, the effect is observed read-only: a main-frame navigation request or URL change, a change in the body's accessibility-tree snapshot, a checked-state change, or `none` within the action timeout. `none` means `not_keyboard_activatable` (EVALUATION_PLAN R09).
4. **Text entry.** Tab to the field, verify it matches `:focus`, then `page.keyboard.type`.
5. **Inspection is read-only, through public Playwright queries only.** That means `locator.and(page.locator('*:focus'))`, `ariaSnapshot({ depth: 1 })` for each stop's role and name, `boundingBox`, `isChecked` and `isEnabled`. No `evaluate` and no focus, click, fill or dispatch call anywhere in the keyboard module, so the existing integrity guard passes unchanged.
6. **Classifications.** `not_keyboard_reachable` and `not_keyboard_activatable` give `finished`/`blocked`, the same as other app observations, so baseline completed against candidate blocked compares as `observed_regression`. `unsupported_action` gives `unsupported`/`inconclusive`.
7. **Evidence.** `StepObservation.keyboard` records the direction, budget, every focus stop (`key`, `role`, `name`, `hasFocus`, `isTarget`), `reachedTarget`, `stoppedBy`, `activationKey` and `activationEffect`. Role and name are what the accessibility tree exposes. They don't show that the page works with a screen reader, and the report must not claim screen-reader usability.
8. **Seeded defect `cand-04`.** On the review page, Place order becomes `<div role="button" onclick="…submit()">`. It has no tabindex and no key handler. The candidate ID is opaque, and the store-internal flag (`placeOrder: 'pointerOnly'`, renamed from the boolean `placeOrderPointerOnly` on 2026-11-24) lives only in `apps/demo-store/src/builds.ts`. This matches EVALUATION_PLAN R07 (submit removed from the tab order). **Seeded defect `cand-05`** (added 2026-11-24): the same div with `tabindex="0"`, so Tab reaches it but Enter does nothing (`not_keyboard_activatable`, R09 class). Decision 0008 covers its effect on the held-out split.
9. **Target size (WCAG 2.2 SC 2.5.8, AA).** Every `activate` or `enterText` target in every profile gets a `targetSize` measurement: width, height, `belowMinimum` (< 24 CSS px in either dimension) and `spacing`. The spacing exception is evaluated by geometry. An undersized target is `clear` if a 24 px circle centred on its box intersects no other target box and no other undersized target's circle. Other targets are links, buttons, form fields, common widget roles and `[tabindex]` elements, up to 300. The inline, user-agent-control, equivalent and essential exceptions need human judgement and are listed as `exceptionsNotEvaluated`. This is evidence only and never fails a step. It isn't a conformance claim, because it covers only the targets the flow acted on.
10. **Migration.** All additions are optional fields or new enum values, so `schemaVersion` stays 1. Old manifests parse unchanged, which a contracts test checks against a recorded run. A manifest that uses the new values won't parse on an older build. That's expected for additive changes.

## Evidence

All results come from `pnpm test` and `pnpm typecheck` in this worktree on 2026-11-24, with Chromium from Playwright 1.64.1.

- Baseline, keyboard profile: completed. On the review page, focus went Demo Store (link) → View cart (link) → Place order (button, target), then Enter caused a navigation. Address was one Tab from Full name.
- cand-04, standard profile: completed. cand-04, keyboard profile: blocked at `submit` with `not_keyboard_reachable`. Focus went Demo Store → View cart → (document) → Demo Store, then stopped on `cycle`. Place order never received focus.
- A probe page with `<div role="button" tabindex="0" onclick>`: keyboard gives `not_keyboard_activatable` (Enter, effect `none`), and standard completes.
- I ran the API run job once on cand-04 with standard and keyboard, in a temporary test that's not committed. Standard gave `no_detected_regression`. Keyboard gave `observed_regression` at `submit`, with a deterministic summary that cites the focus failure.
- Target size on baseline: the "View cart" link measured 67.8×18 px, so it's `belowMinimum` with spacing `clear`. All buttons and fields measured 38–40 px tall.
- Spy test: wrapped `focus`, `click`, `dblclick`, `tap`, `check`, `uncheck`, `setChecked`, `fill`, `dispatchEvent`, `selectOption`, `pressSequentially`, `type` and `press` on the Page, Frame, Locator and ElementHandle prototypes. A full baseline keyboard run made zero calls to any of them.

## Limits

- Iframes aren't traversed. Focus stops are compared by role, name and box, so two identical controls at the same position would look like a cycle.
- `content_change` relies on the accessibility tree. A key press that only changes something invisible to that tree reads as `none`.
- The 80-press budget and forward-only traversal mean a page with more than 80 tab stops before the target reports `stoppedBy: 'budget'`, which still counts as `not_keyboard_reachable`. The evidence says which one happened.
- The `unsupported_action` comparison note reads as `flow_compatibility` in `packages/analysis/src/compare.ts`, which isn't my file. A dedicated note is suggested at merge.
- This doesn't test screen readers, switch devices or a tremor user's real pointer accuracy.
