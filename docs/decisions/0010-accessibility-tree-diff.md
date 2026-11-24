# 0010: Accessibility-tree diff at checkpoints, as evidence (axe deferred)

Date: 2026-11-24 · Status: proposed (branch `feat/a11y-tree-diff`) · Handoff task 3, first half · WCAG 4.1.2 (name, role), 1.3.1 (structure)

## Context

For screen-reader users, the most common regression is a lost name, role or structure, and the task still completes for a mouse user. The handoff asked for an old-vs-new accessibility-tree diff plus axe, worded "name or role changed", never "accessible".

## Decisions

1. **Capture** (`packages/runner/src/a11y-tree.ts`). At every `checkpoint` step, in every profile, the runner records Playwright's `page.locator('body').ariaSnapshot()`: role, name and text, as the browser exposes them. It's the same read-only call the keyboard profile already uses. No script runs in the page. Capped at 40,000 characters (`truncated` is recorded).
2. **Typed values are redacted before saving.** The first version stored "Ship to: Zelda Uniquevalue-7f3a" from the review page, and the existing "typed values never reach the manifest" test caught it. Every value the flow typed is now replaced with `[typed value]`, longest first. Both sides get the same replacement, so the diff is unaffected.
3. **Diff** (`packages/analysis/src/a11y-diff.ts`, browser-safe). This is a line-multiset diff after normalizing indentation and dropping property lines (`/url`). It's then classified as: a name lost (same role, no name), a role changed (same name, other role), or structure lost (fewer list, listitem, heading, table, landmark… roles).
4. **Evidence, never pass or fail.** A tree can change harmlessly (a copy edit), so the report gets a section, "What assistive technology is told", with one card per checkpoint (standard profile preferred). It has a plain-English headline ("…what the new version tells assistive technology changed"), one point per change ("The link "Demo Store" no longer has a name, so a screen reader would announce it only as "link"."), and a caveat ("…not a screen-reader test, and a change is not necessarily a problem: check it by hand"). The raw lines are under "For engineers". The check counts and verdict are unchanged. Tests assert the section never says "accessible", "safe", "Passed" or "Failed".
5. **Seeded case `cand-07`** (R10/1.3.1 class, no task impact). The header "Demo Store" link's text is `aria-hidden`, so the link has no name, and order lines render as `div`s instead of a list. Every step completes with mouse and keyboard, and the diff shows exactly those two changes. The draft gold label (`expectedTreeChange`) is in `eval/ground-truth/p0-cases.json`.
6. **axe is deferred to its own decision.** `@axe-core/playwright` 4.14.0 exists on npm (checked 2026-11-24; peer `playwright-core >= 1.0.0`; depends on `axe-core ~4.14.0`, MPL-2.0). It runs by injecting axe-core into the page and evaluating it there, which the integrity rules otherwise avoid in the runner. That needs a separate decision: where it runs, which profiles, that it reads only, its licence, and pinning.
7. **Migration.** The optional `StepObservation.accessibilityTree` and the new build ID are additive, so `schemaVersion` stays 1.

## Not covered

- The tree isn't sent to the AI explainer yet (bundle and prompt change).
- Only checkpoints are captured. A flow without checkpoints shows no section.
- The diff is textual. A reordered list, or a name changed only in letter case, reads as removed plus added. Live regions, focus order and announcement wording aren't compared.

## Evidence

From 2026-11-24, Node 25.8.2, Chromium from Playwright 1.64.1. `packages/runner/test/a11y-tree.test.ts`: only checkpoints carry a tree; typed values are absent; cand-07 completes in standard and keyboard; the diff is `nameLost: link "Demo Store"`, `structureLost: list, listitem`. `pnpm test` 319 passed; `pnpm test:e2e` 12 passed, including cand-07 standard through the UI: "No regression detected", the panel shows both changes and the caveat, and no `/safe/i`.
