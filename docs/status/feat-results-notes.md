# feat/results: PM results view (2026-11-24)

Branch `feat/results` off `pm-platform`. Backlog: P1-08 (no incomplete/unsupported profile appears passed).

## What runs
- `packages/analysis/src/plain-english.ts`: deterministic translator (no model call, browser-safe). For a failing,
  not-executed, or unsupported step/profile it returns a PM headline, "what this means for users", and the verbatim
  technical record. Covers all 9 `FailureReason` values, not-executed steps, old-version-only failures, missing
  attempts, deployment-changed, attempt errors with no failed step, and unsupported profiles. Also `checkState`,
  `countChecks`, `verdictHeadline` (counts only, e.g. "2 of 3 checks failed on the new version · 1 needs a look").
- Report (`RunReport.tsx`), in order: verdict header (counts + state chips + run status + the old coverage line),
  results matrix (steps × profiles, old/new), "What went wrong" cards (headline, user impact, old vs new screenshots,
  explanation with provenance, "For engineers" fold with raw errors, observation panel, timelines), "Your release
  decision" (ReviewPanel, same contract values, PM wording and hints), other checks (passed / not supported), run details.
- `/runs` page (`Runs.tsx`) + nav link in `App.tsx`: every run with test case, candidate, date, passed / failed /
  inconclusive / not-supported counts, linking to the report.
- `GET /api/v1/runs?all=1` returns every run; default stays the latest 20 (NewComparison unchanged).

## Check states
passed = no_detected_regression or improvement · new_problem = observed_regression · already_broken = preexisting_failure ·
needs_look = suspected_regression or inconclusive (flow_compatibility / deployment_changed / unclassified) ·
couldnt_run = inconclusive (infrastructure), or no comparison on a finished run · not_supported = verification unsupported ·
running = no comparison yet on an active run.

## Commands and results (run in this worktree)
- `pnpm typecheck` → `tsc -p tsconfig.json --noEmit`, no errors
- `pnpm test` → `Test Files  21 passed (21)` / `Tests  190 passed (190)`
- `pnpm --filter @releaselens/web build` → `✓ built`
- Visual check: vite on 127.0.0.1:3100 with a throwaway config that served the three recorded fixtures (deleted after);
  Playwright screenshots of all three reports and /runs, no console errors, zero `/safe/i` matches on any page,
  tab order reaches nav → matrix (scrollable region, tabIndex 0) → evidence links; focus ring visible.
- NOT run (per instructions, fixed ports): `pnpm test:e2e`, `pnpm test:prototype`.

## Merge notes
- e2e selectors kept on purpose: "Observed regression"/"No detected regression" exact text inside per-profile regions
  named by the profile label, "Emulation — not native browser zoom", "^Partially completed", "Not executed — unsupported",
  radio names "Confirmed regression"/"Fix before release", label "Note", button "Save review", "Saved revision N",
  "No regression detected in 1 completed comparison", the custom-target origin text and "app’s own data is not reset".
  Expected to pass but unverified until someone runs `pnpm test:e2e`.
- No UI copy contains "safe" (including "safety"): the e2e asserts zero `/safe/i` matches.
- The web app imports `@releaselens/analysis/plain-english` (new subpath export in packages/analysis/package.json).
  It resolves through the root `node_modules` link; `apps/web/package.json` was not changed to avoid a lockfile
  conflict. Add `"@releaselens/analysis": "workspace:*"` to web deps when the lockfile is next regenerated.
- `labels.ts` imports `fixtures/flows/checkout-v1.json` so demo runs get element names ("the "Place order" button").
  Custom runs use `run.request.flow`. Without a flow the translator parses the target from the runner message.
- Profiles are data-driven: matrix columns come from `run.pairs`; `profilePhrase` has an entry for `keyboard`
  ("only a keyboard") and falls back to the profile label for unknown ids.
- If `FailureReasonSchema` gains values (e.g. a keyboard-specific reason), `plain-english.ts` and
  `FAILURE_SHORT` in `labels.ts` will fail typecheck on purpose so every reason gets a translation.
- `App.tsx` change: one `/runs` route and a two-link nav. The other coder's "Test cases" link goes in `.app-nav`.
- `api.ts` gained `listAllRuns`.

## Unfinished / limitations
- The old `ExplanationPanel` and `ObservationPanel` text is unchanged (engineer-facing); only placement moved.
- Passed checks show final-step screenshots in a fold; there is no per-cell screenshot drill-down from the matrix.
- Screenshot images are `loading="lazy"`; images inside closed folds are not in the accessibility tree until opened.

## Keyboard branch values (added after the team lead's note)
Handled by string value until the keyboard branch merges: profile `keyboard`, build `cand-04` (existing `buildLabel` gives
"Candidate build 04"), reasons `not_keyboard_reachable`, `not_keyboard_activatable`, `unsupported_action`.
- `KeyboardFailureReason` / `AnyFailureReason` in plain-english.ts keep the maps exhaustive before and after merge.
  After merge, `AnyFailureReason` can collapse to `FailureReason`, and the `as never` casts in tests can go.
- `unsupported_action`: the check state is `not_supported` (unless a real regression was observed earlier), the matrix cell reads
  "Not supported", and the headline says "marked not supported rather than passed or failed".
- Optional step fields `keyboard` and `targetSize` are read defensively (assumed camelCase `focusSequence` of
  `{role, name}`, `activationKey`, `observedEffect`), copied verbatim into the engineers fold, and never change a state.
- `compare.ts` NOT touched: the keyboard branch should give `unsupported_action` its own comparison note
  (`'unsupported_action'`). `COMPARISON_NOTE` in labels.ts already has wording for it.
