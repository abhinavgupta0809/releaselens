# Build status

Update this at the end of every implementation session (template in `BACKLOG.md`).

---

Date / contributor: 2026-12-01 (third session) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: decision 0018 (results detail, eval set page, unseen set). Branch `feat/demo-scenarios`.

What runs end to end now: results with measurements and reasons to trust or doubt them; `/evals/set`; `pnpm eval:verify`.

Changed contracts: none. Published summary gains `unseen`; new `eval/published/eval-set.json`.

Commands and actual outcomes: unseen set, 30 releases × 7 checks × 3 runs: 22 of 55 broken checks caught, 18 missed, 15 unclear; 21 false alarms and 54 unclear of 155 fine checks. Evidence: `eval/results/2026-12-01-unseen`. No model calls in the app or evals.

Known limitations: the runner can press a control a person can't scroll to (found by the unseen set, not fixed). Fixed steps can't follow renamed controls or added steps. Labels by AI only; zoom on one laptop; judge not validated; pilot not run.

Next smallest task: stop the runner scrolling where a person can't, then a new unseen set; the pilot.

---

Date / contributor: 2026-12-01 (second session) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: decision 0017 (Clinic E, Shop E, double press, Reset demo, AI evaluation rerun). Branch `feat/demo-scenarios`.

What runs end to end now: seven checks on fourteen releases; a Reset demo button.

Changed contracts (additive): `ProfileId` + `double_press`; `BuildId` + `cand-20`, `cand-21`; `FailureReason` + `target_covered`, `repeated_submission`; optional `StepObservation.doublePress`; `POST /api/v1/demo/reset`.

Commands and actual outcomes: see the commit message and decision 0017. Paid calls: $5.54 (evals only), $10.01 of $15 in total.

Known limitations: zoom verified on this laptop only. Judge not validated by people; labels by one author; GPT models not run; pilot not run.

Next smallest task: the pilot.

---

Date / contributor: 2026-12-01 / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: decision 0016 (P1-01 native zoom; product-manager results). Branch `feat/demo-scenarios`.

What runs end to end now: the same walk-through with six checks, including real browser zoom at 300% and 400%, ending in a result grouped by problem with one decision each.

Changed contracts (additive): `ProfileId` + `zoom300`; `zoom400` now runs; optional `ProfileMeasurement.zoom`; a run may request every profile.

Commands and actual outcomes: see the commit message. Detection 72/72 cells (60/60, 0/156). No model calls.

Known limitations: zoom verified on this laptop only; no zoom-only planted bug; AI not evaluated on zoom; AI results describe the apps' earlier look. Pilot, labels and GPT models as before.

Next smallest task: the pilot.

---

Date / contributor: 2026-11-30 / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: decision 0015 (designed demo apps, marked changes). Branch `feat/demo-scenarios`.

What runs end to end now: start page with a slider → see what changed (journey with counts, numbered changes, slider, clickable) → code difference → test → decide.

Changed contracts: none. Store pages gained a `look`; generated `prototypes.json` gained `looks`.

Commands and actual outcomes (2026-11-30): see the commit message. Detection rerun 48/48 cells (36/36, 0/108), earlier 15/15; screenshot comparison now 7/9 and 3/3. No model calls.

Fixed 2026-11-30: a fresh clone didn't start, because the `data/` ignore rule hid `fixtures/data/booking-standard-v1.json` and `signup-standard-v1.json`. Both are now tracked (owner approved); `*.local.json` and every other `data/` folder stay ignored.

Known limitations: AI results describe the apps' earlier look. Pilot, labels and GPT models as before.

Next smallest task: the pilot.

---

Date / contributor: 2026-11-29 (second session) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: decisions 0013 (walk-through redesign) and 0014 (simulators, watching the test, trust panel), plus the claim checker's "e.g." fix. Branch `feat/demo-scenarios`.

What runs end to end now: start page → try both versions (live, simulated phone or laptop, old flow and new flow) → code difference → test it like people (watch real screens) → result with the problem marked on the screen, how it was tested, how far to trust it → saved decision.

Changed contracts (additive): optional `StepObservation.targetBox`, optional `Run.live`. Clickable prototypes are static files built by `pnpm demo:prototypes`. Ports movable by environment variable; end-to-end tests use 3100/3101/4300/4301.

Known limitations: published AI scores were measured before the "e.g." fix and say so; rescored on the same saved answers, pass^5 is Opus 6/9 and Haiku 4/9. Live Haiku answers are still sometimes withheld (for example over the 500-character summary limit). Everything listed in the previous entry about the pilot, labels and GPT models still holds. The Nielsen table in 0013 is our own assessment.

Next smallest task: the pilot, on the clinic or event app (the start page gives away Shop A and C).

---

Date / contributor: 2026-11-29 / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: decision 0012 (demo scenarios, replay, Evals page, model comparison). Branch `feat/demo-scenarios` off `main` (200224f), in a separate worktree folder `releaselens-demo`. `main` and the original folder are unchanged.

What runs end to end now: start page with three before/after apps (shop, clinic, event; four releases each) → real Playwright runs under Clicking, Small screen, No mouse and Slips off → report with a plain headline, who is affected, side-by-side replay of real step screenshots, browser facts beside the explanation → saved decision. `/evals` shows published, saved results.

Changed contracts (additive; `schemaVersion` stays 1): `ProfileIdSchema` + `small_screen`; `BuildIdSchema` + `cand-08`…`cand-19`; `DemoFlowIdSchema` (checkout-v1, booking-v1, signup-v1); `SCENARIOS`; API 400 `build_flow_mismatch`. `AnalysisResult.servedModel` optional. The shop's base look changed, so screenshots from before today look different; frozen sets dev-v1/dev-v2 and recorded runs are untouched.

Commands and actual outcomes (2026-11-29, darwin/arm64, Node 25.8.2):
- `pnpm typecheck` → clean. `pnpm test` → 435 passed, then 6 more added and passing in `eval/test/answer-key-isolation.test.ts`. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 16 passed.
- Detection: 48/48 cells right in all 3 repeats (36/36 caught, 0/108 false alarms); earlier builds 15/15.
- Models on `eval/cases/demo-v1` (9 cases × 5): Haiku 5.5 pass@5 9/9, pass^5 4/9; Opus 5.5 pass@5 9/9, pass^5 3/9. No infrastructure errors. Judge: 9/9 bad answers failed, not validated by people. Estimated eval spend $4.47 of $15.
- One live app run (Shop A): Haiku's answer was withheld by the checker (`code_cause in uncertainties`), shown as "AI explanation unavailable".

Known limitations: GPT models not run (no key). One-author labels. Pilot not run. No human labels for the judge. `claim-lint.ts` splits sentences after "e.g." (3 wrongly withheld answers) and its list of "unknown" phrasings is narrow (decision 0012 §12). Slip-off evidence never says a normal click follows the cancelled press. Native 400% zoom still a spike.

Evidence paths: `eval/results/2026-11-29-demo-v1/`, `eval/results/2026-11-29-detection/`, `eval/published/summary.json`.

Next smallest task: run the pilot; two people label answers with `.eval-data/label-sheet.html` (rebuild with `eval/scripts/label-sheet.ts`); add `OPENAI_API_KEY` and rerun `pnpm eval:models` (it resumes).

---

Date / contributor: 2026-11-24 (second session, accessibility-tree diff) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: handoff task 3, first half: accessibility-tree diff as evidence (WCAG 4.1.2, 1.3.1). Decision `0010-accessibility-tree-diff.md`. Branch `feat/a11y-tree-diff` off `feat/eval-v4-prompt` (PR #9). axe is deferred to its own decision.

What runs end to end now: every checkpoint records the page's accessibility tree, read-only and with typed values redacted. The report has a new section, **"What assistive technology is told"**, with one card per checkpoint, old vs new: a plain headline, one point per change (a lost name, a role change, a lost list or heading…), a caveat that it's not a screen-reader test and not necessarily a problem, and the raw lines under "For engineers". On **Candidate build 07**, every check passes, and the section shows: "The link "Demo Store" no longer has a name…" and "A list was removed…".

Changed contracts (additive): `BuildIdSchema` + `cand-07`; optional `StepObservation.accessibilityTree` (`snapshot` ≤ 40,000 characters, `truncated`); `MAX_TREE_CHARS`. Analysis: `diffAccessibilityTree`, `describeTreeChange` (browser-safe, exported through `@releaselens/analysis/plain-english`). Web: `AccessibilityTreeChanges` in RunReport. Gold: cand-07 with `expectedTreeChange` (draft).

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- Tests written first: diff and wording (6, seen failing first), runner against the real store (4), store markup (1), web section (2), E2E (1).
- Found by an existing test: the first capture stored a typed name echoed on the review page ("Ship to: Zelda Uniquevalue-7f3a"). Typed values are now redacted before saving, with a test.
- `pnpm typecheck` → clean. `pnpm test` → 319 passed. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 12 passed.
- `pnpm view @axe-core/playwright` → 4.14.0, peer `playwright-core >= 1.0.0`, depends on `axe-core ~4.14.0` (MPL-2.0). Not installed.
- No live model calls.

Known limitations: decision 0010 "Not covered" (no AI input yet, checkpoints only, a textual diff). Redaction covers values the flow typed, not other personal data a page shows.

Evidence paths or run IDs: test output only.

Next smallest task: decide how axe may run (decision 0011: profile, read-only guarantee, licence, pin), then add axe rule results as evidence beside the tree diff.

---

Date / contributor: 2026-11-24 (second session, prompt v4 + dev-v2 batch) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: prompt v4 and a second live batch (decision 0008), with the pointer-cancellation case. Branch `feat/eval-v4-prompt` off `feat/pointer-cancellation` (PR #8, merged in after the two-phase probe fix).

What runs end to end now: live explanations use `finding-analysis/v4`, which states the output limits. Eval set `eval/cases/dev-v2` = dev-v1 + `cand-06-pointer_cancel-submit` (from `run_mwuqdry1_77a871`, made with model calls off; standard no regression, slip-off observed regression).

Changed contracts: none beyond PR #8. `PROMPT_VERSION` = v4.

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- Prompt test: v4 states 6/4/4 and 120/500, and the schema accepts exactly those limits and rejects one more (checked by parsing, not by reading Zod internals).
- **Live batch (approved by Abhinav)** `pnpm eval:run --mode live --set eval/cases/dev-v2 --repeats 3 --yes` → `eval/results/2026-11-24-live-dev-v2-v4/`: M1 12/15, M2 12/15, M3 1/15, M4 12/12, M5 11/12, M6 12/12, M7 4/5, p50 9282 ms / p95 12092 ms, estimated $0.0263 (total about $0.0775 of $10). Rejections: 2 × 7 observations (v4's stated limit didn't prevent it), 1 × `code_cause` flag on an honest-limit sentence (left for calibration). cand-06: category 3/3, impact 2/3.
- `pnpm typecheck` → clean. `pnpm test` → 304 passed. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 11 passed.

Known limitations: observation overrun is unresolved (decision 0008 lists the options). The cand-06 case was frozen before the two-phase probe, so its evidence has no `actedOn`.

Evidence paths or run IDs: `eval/cases/dev-v2/`, `eval/results/2026-11-24-live-dev-v2-v4/`.

Next smallest task: handoff task 3 (accessibility-tree diff plus axe): check the `@axe-core/playwright` package first.

---

Date / contributor: 2026-11-24 (second session, pointer cancellation) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: handoff task 2, pointer cancellation (WCAG 2.2 SC 2.5.2) as the `pointer_cancel` profile. Decision `0009-pointer-cancellation-profile.md`. Branch `feat/pointer-cancellation` off `feat/eval-v3-prompt` (PR #7).

What runs end to end now: on New comparison, tick **Pointer slip-off**. For each click, the runner presses the control, slides 40 px off, and releases outside it (real mouse input only), then clicks normally if nothing happened. On **Candidate build 06** ("Place order" also submits on pointerdown), standard and keyboard pass, and slip-off reports an observed regression at `submit`. The report says: "Someone who presses the "Place order" button by mistake, for example because of a hand tremor, can't cancel it on the new version: it acted on the press, even though the pointer slid off before release." The impact cites WCAG 2.5.2 and says it's not a study with tremor users. "For engineers" shows the press and release points and the effect.

Changed contracts (additive; `schemaVersion` stays 1): `ProfileIdSchema` + `pointer_cancel`; `FailureReasonSchema` + `pointer_not_cancellable`; `BuildIdSchema` + `cand-06`; optional `StepObservation.pointerCancellation` (`pressedAt`, `releasedAt`, `effect`). Runner: `observe.ts` (shared read-only effect observer; the keyboard `pressAndObserve` now uses it), `pointer-cancel.ts`. `actOn` now passes the runner's own classified failures through instead of re-classifying them. Gold labels: cand-06 added (draft).

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- `packages/runner/test/pointer-cancel.test.ts` written first. Release-point geometry; baseline completes with every probe `none`; cand-06 completes in standard and keyboard and fails under slip-off (`navigation`); a hover tooltip isn't an effect; a checkbox toggling on press is (`state_change`).
- Found along the way: the probe detected the press, but `actOn` re-labelled the failure as `action_timeout` (checkbox) or `inconclusive` (after navigation). Fixed by rethrowing classified step failures.
- `pnpm typecheck` → clean. `pnpm test` → 302 passed. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 11 passed (new: cand-06 standard + slip-off in the UI, plain-English headline, no `/safe/i`).
- No live model calls.

- Amended the same day: the first PM headline said the button "acted on the press", but the probe observed press, slide and release together and couldn't tell which. The probe now observes the two phases and records `actedOn` (`press` | `release_outside`), and the wording names only that phase. `pnpm test` → 304 passed, `pnpm test:e2e` → 11 passed.

Known limitations: decision 0009 "Not covered": activate steps only, no drag, exceptions not judged, no tremor-user claim. If no release point fits on screen, the step isn't probed; that shows only as a missing `pointerCancellation`, not in the PM view.

Evidence paths or run IDs: test output only.

Next smallest task: freeze a cand-06 slip-off case into a new eval set and include it in the next approved live batch (the first non-blocker gold label). Then handoff task 3 (accessibility-tree diff plus axe).

---

Date / contributor: 2026-11-24 (second session, prompt v3 + EV-03) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: fixes from the first live batch (decision 0008) and EV-03. Branch `feat/eval-v3-prompt` off `feat/ev-01-eval-harness` (PR #6).

What runs end to end now: live explanations use prompt **`finding-analysis/v3`**. The model sees evidence as `[O1]`/`[S1]` labels (images are sent as "Image evidence ID S1:"), and its citations are translated back to real IDs before validation. The report and saved runs are unchanged. Keyboard-profile observations now carry the Tab stops and the key's effect, so the model can ground a keyboard finding. The claim linter accepts the two honest sentences it wrongly flagged in the live batch. `pnpm eval:run --mode replay --results <live run> --set <set>` re-scores an earlier live run's saved records.

Changed contracts: none in `packages/contracts`. Analysis: `ModelCallRecord.evidenceAliases` (optional; v3 records), `renderPrompt` returns `aliases`, new exports `evidenceAliases`, `resolveAliases`, `RenderedPrompt`; `PROMPT_VERSION` = v3; `CAPTURE_LIMITATIONS` text updated. Observation text for keyboard steps is longer, so frozen keyboard cases report `bundleChanged`.

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- New tests written first and seen failing (8): v3 prompt shape (labels, no real IDs in the text, complete label map), label translation, the two real Haiku sentences, keyboard observation text. An unknown label (`O9`) is rejected.
- `pnpm eval:run --mode replay --results eval/results/2026-11-24-live-dev-v1 --set eval/cases/dev-v1` → M1 10/12, M2 10/12, M3 0/12, M4 10/10, M5 10/10, M6 10/10, M7 4/4; valid when saved 8, valid now 10, newly rejected 0, newly accepted 2; calls on a changed bundle 6 (the keyboard cases). Saved at `eval/results/2026-11-24-live-dev-v1-rescored/`.
- `pnpm typecheck` → clean. `pnpm test` → 293 passed. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 10 passed.
- No live model calls.

- **v3 live batch (approved by Abhinav)** `pnpm eval:run --mode live --set eval/cases/dev-v1 --repeats 3 --yes` → `eval/results/2026-11-24-live-dev-v1-v3/`: M1 10/12, M2 10/12, M3 0/12, M4 10/10, M5 10/10, M6 10/10, M7 4/4, p50 5420 ms / p95 11552 ms, estimated $0.0177 (ledger $0.0335 → about $0.051). **0 cited IDs outside the bundle**, against 2 in v2. 2 new schema rejections: 7 observations where the schema allows 6. The prompt never states that limit, and the API did not enforce it.

Known limitations: the linter fixes were tuned on the same development cases they are scored on. Twelve calls can't separate a v3 effect from chance. For the keyboard cases, v2 and v3 differ in evidence (Tab stops) as well as prompt.

Evidence paths or run IDs: `eval/results/2026-11-24-live-dev-v1-rescored/`.

Next smallest task: state the observation limit (at most 6) in the prompt as v4. That needs a decision; one sentence. Then pointer cancellation as a failed check (Abhinav chose this over evidence only).

---

Date / contributor: 2026-11-24 (second session, EV-01) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: EV-01 (explainer evaluation harness), EVALUATION_PLAN §9.3, decision 0008. Branch `feat/ev-01-eval-harness` off `feat/ev-02-claim-lint` (PR #5).

What runs end to end now:
- `pnpm eval:freeze --runs <dir> --out eval/cases/<set> [--only …]` freezes real findings: manifest plus hash-checked bundle screenshots, no answers.
- `pnpm eval:run --mode replay [--runs data/runs]` re-scores saved real output with the current validator. It makes no model calls.
- `pnpm eval:run --mode live --set eval/cases/<set> --repeats N` prints the plan, and `--yes` makes the calls through the product explainer and spend guard (Haiku only).
- Both modes write `eval/results/<timestamp>-<mode>/calls.jsonl` and `summary.md` with M1–M9, numerator and denominator each, n/a for an empty denominator, and a per-profile table. `pnpm eval:replay-validation` now runs replay mode. The old `scripts/replay-validation.ts` is unused but still in the tree: a safety check blocked its deletion in this session, so delete it by hand.

Changed contracts: none in `packages/contracts`. `eval/ground-truth/p0-cases.json` adds `expectedFinding` and `labelStatus` (draft). `vitest.config.ts` and `tsconfig.json` include `eval/`. `.gitignore` adds `.eval-data/`.

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- `eval/test/harness.test.ts` (11 tests): replay of the committed recorded runs, freezing (only manifest, images, case file; no answer fields; tampered image refused; existing set refused), live mode with a stand-in provider (4 rows for 2 cases × 2 repeats; the release-verdict output is caught), provider failure → error row, scoring denominators and n/a, M7 true-repeat rule, ground truth read only by the scorer.
- `pnpm eval:run --mode replay --runs fixtures/recorded-runs` → 2 calls: M1 2/2, M2 2/2, M3 0/2, M4 2/2, M5 2/2, M6 2/2, M7 n/a, M8 n/a, M9 p50 9142 ms / p95 10187 ms; valid when saved 2, valid now 2. Committed at `eval/results/2026-11-24-replay-recorded/`.
- Replay of local `data/runs` (7 saved calls) → M1 5/7, M2 5/7, M3 0/7, M4 5/5, M5 5/5, M7 n/a. Estimated cost $0.0114, the same total decision 0003 recorded, arrived at separately.
- 4 runs with model calls off (`RL_DISABLE_DOTENV=1 RL_DATA_DIR=.eval-data pnpm dev:prototype`; each comparison matched gold), frozen as `eval/cases/dev-v1`.
- `pnpm eval:run --mode live --set eval/cases/dev-v1 --repeats 3` without `--yes` → "Plan: 4 cases × 3 repeats = 12 calls on claude-haiku-5-5. Worst-case reservation $0.216; estimated spend so far $0.0114 of $10. Not run". The spend ledger was unchanged (7 entries before and after).
- `pnpm typecheck` → clean. `pnpm test` → 284 passed. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 10 passed.
- **First live batch (approved by Abhinav): not completed.** `pnpm eval:run --mode live --set eval/cases/dev-v1 --repeats 3 --yes` → all 12 calls refused with `401 authentication_error: invalid x-api-key` (for example `req_011ChMnP4cXpH9tPxSeV4Kwq`), 83 ms p50. Estimated spend unchanged at $0.0114. The harness used the `.env` key: no shell-level key was set, and the key has no quotes or whitespace. `.env` was last changed 2026-10-20, when live calls worked, so the key is likely revoked or expired. That is unconfirmed; the Anthropic Console would show it. The output was moved out of `eval/results/`, because a 0/12 there would read as model unavailability.
- Fix from that run: live batches now stop at the first authentication or permission refusal (`isAuthFailure`, test added), so a bad key costs one refused call instead of every call in the batch. `pnpm test` → 285 passed.

- **Live batch rerun after Abhinav replaced the key** (same command, `eval/results/2026-11-24-live-dev-v1/`): 12 calls on `claude-haiku-5-5`, `finding-analysis/v2`. M1 8/12, M2 8/12, M3 2/12, M4 8/8, M5 8/8, M6 8/8, M7 4/4, M8 n/a, M9 p50 10226 ms / p95 13186 ms. By profile, M2: standard 3/3, keyboard 4/6, reflow320 1/3. Estimated cost $0.0221; the ledger went from $0.0114 to $0.0335, consistent. The 4 rejections: 2 cited observation IDs with the `obs:` prefix dropped (correct rejections), and 2 claim-linter flags that on the author's first reading are false positives ("…for screen readers are not established"; "unknown whether … hidden by CSS"). Details are in that summary. The linter rules weren't changed after seeing them.

Known limitations: every gold label is a one-author draft. Every case so far is a blocker, so M4/M5 can't tell a discerning model from an always-"blocker" one. M8 has no cases (EV-04). Replay error rows can't say why a saved call failed (`recorded_error`): records store the message, not a kind. Live mode is tested with a stand-in provider only, and has never made a real call.

Evidence paths or run IDs: `eval/cases/dev-v1/`, `eval/results/2026-11-24-replay-recorded/`; source runs in local `.eval-data/runs/` (gitignored).

Next smallest task: decide on the two linter false positives (widen the assistive-tech disclaimer verbs; decide whether listing a possible code cause as unknown in `uncertainties` is allowed), and on making observation IDs harder to mis-copy. Then EV-03.

---

Date / contributor: 2026-11-24 (second session, EV-02) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: EV-02 (claim linter in the validator), EVALUATION_PLAN §9, decision 0008. Branch `feat/ev-02-claim-lint` off `feat/seed-keyboard-activatable` (PR #4, into `pm-platform`).

What runs end to end now: everything below, plus live model output is now also checked for claims in its own wording. If an explanation says the release is safe or ready, gives a conformance verdict, claims assistive-technology use, names a code or DOM cause that isn't in the supplied text, or says an unexecuted step passed, it is rejected. The report then shows "AI explanation unavailable" with `claim: <class> in <field>`. That is the existing invalid-output path, and the error never repeats the banned wording. `pnpm eval:replay-validation [dataDir]` re-scores saved real output with the current validator and makes no model calls.

Changed contracts: none in `packages/contracts`. Analysis-internal: `EvidenceItem.status` (optional, set on observations); new `lintClaims` and `ClaimClass` exports; `CAPTURE_LIMITATIONS` moved to `capture-limitations.ts` unchanged, so the prompt is still `finding-analysis/v2`.

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- `packages/analysis/test/claim-lint.test.ts` written first: 19 of 31 failed before the linter existed. The 12 that passed were the acceptable-wording cases, which pass trivially without it.
- First replay of saved real output flagged all 7 Haiku outputs as `code_cause`: a false positive from the model repeating the capture limits. Fixed by counting the capture limits as supplied text, with a regression test using a real Haiku sentence.
- `pnpm eval:replay-validation` → 7 saved outputs (data/) · passed when saved 5 · pass now 5 · newly rejected 0 · with claim flags 0. `.capture-data` → 2 · 2 · 2 · 0 · 0.
- `pnpm typecheck` → clean. `pnpm test` → 26 files / 273 passed. `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 10 passed.
- No live model calls.

Known limitations: rules work one sentence at a time and miss paraphrases (decision 0008 lists them). The linter's precision is unmeasured. Seven saved outputs on two bug types can't estimate it, so that waits for the human calibration (§9.4). `nextChecks` is exempt from every class except release verdict.

Evidence paths or run IDs: saved model calls under `data/runs/run_mvh*/model-calls/` (local, gitignored).

Next smallest task: EV-01 (frozen bundles → calls → `calls.jsonl` + table), reusing `scripts/replay-validation.ts` for replay mode. Or EV-03 (focus sequence in the bundle, prompt v3).

---

Date / contributor: 2026-11-24 (second session) / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: handoff task 1 (seed `not_keyboard_activatable`), part of P1-02; AI evaluation plan (EVALUATION_PLAN §9, decision `0008-ai-evaluation-plan.md`, new tasks EV-01..06). Branch `feat/seed-keyboard-activatable` off `pm-platform`.

What runs end to end now: everything in the entry below, plus **Candidate build 05**. "Place order" is a focusable `div role="button"` with a click handler and no key handler. The standard run reports no detected regression. The keyboard run reaches Place order by Tab, presses Enter, and nothing happens, so it records an observed regression at `submit` (`not_keyboard_activatable`, `activationEffect: none`). The report reads: the "Place order" button could be reached with Tab, but pressing Enter did nothing.

Changed contracts: `BuildIdSchema` adds `cand-05` (additive; `schemaVersion` stays 1). Store-internal: `BuildConfig.placeOrderPointerOnly: boolean` becomes `placeOrder: 'button' | 'pointerOnly' | 'focusableNoKeys'` (in `apps/demo-store/src/builds.ts` only; nothing outside the store reads it). `eval/ground-truth/p0-cases.json` adds gold entries for cand-04 and cand-05, which also extends the prompt-leak test.

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2):
- New tests written first and seen failing (3 failed: store render, runner keyboard run, API options list), then passing after the change.
- `pnpm typecheck` → clean.
- `pnpm test` → 25 files / 241 tests passed (238 before; +1 store, +2 runner).
- `RL_DISABLE_DOTENV=1 pnpm test:e2e` → 10 passed (9 before; +1 cand-05 keyboard activation test, which also checks no `/safe/i` text).
- No live model calls.

Known limitations:
- cand-05 is in the R09 bug class, which EVALUATION_PLAN puts in the held-out split. cand-05 doesn't count as held-out. Owner D picks between a separate held-out R09 build and moving R09 to development (decision 0008, open).
- Found while planning, not fixed: `validateAnalysis` doesn't read free text, so a live summary claiming release safety or screen-reader use would pass (EV-02). The evidence bundle omits the keyboard focus sequence (EV-03).
- Everything in the entry below still applies.

Evidence paths or run IDs: test output only; no screenshots or recorded runs this session.

Next smallest task: EV-02 (claim linter in the validator, with unit tests per flag class). Then handoff task 2 (pointer cancellation, SC 2.5.2).

---

Date / contributor: 2026-11-24 / Abhinav with Claude Code (Opus 5.5 lead; three Opus coders in parallel worktrees, one Haiku researcher)
Current phase and task IDs: product direction for the PM: **a product manager without engineering time writes test cases, compares old vs new, and reads in plain English what passed, what failed and why, then makes the release decision.** Built on branch `pm-platform` = `main` + Tavishi's `custom-targets` + three feature branches:
- `feat/test-cases`: P2-01 (flow editor, immutable versions). Decision `0005-test-case-authoring.md`.
- `feat/keyboard`: P1-02 (keyboard semantic executor, focus sequence) plus a WCAG 2.2 SC 2.5.8 target-size measurement (evidence only). Decision `0007-keyboard-profile.md`.
- `feat/results`: P1-08 in part (no unsupported or unexecuted profile appears passed), with a deterministic plain-English failure translator, a PM report, and runs history. No decision record. Branch notes are in `docs/status/feat-*-notes.md`.

What runs end to end now: `pnpm dev:prototype` → **Test cases** (`/test-cases`): copy a built-in or write a new test case from plain steps (Go to page, Click, Type, Check visible, Checkpoint); problems show in plain English next to the field; each save is a new immutable version → **Run against old vs new** → New comparison runs that exact version → report: verdict counts ("1 of 2 checks failed on the new version"), a steps × profiles matrix with old/new cells, a "What went wrong" card per failure (plain-English headline, what it means for users, old vs new screenshots, explanation with provenance, raw errors under "For engineers"), then "Your release decision" (same review contract, PM wording) → **Runs** (`/runs`) lists every run with counts. The keyboard profile runs real Tab/Enter/Space with no programmatic focus or click. On `cand-04` ("Place order" is a clickable div with no tab stop), standard reports no detected regression, while keyboard reports an observed regression at `submit` (`not_keyboard_reachable`) and the report lists the Tab stops it saw.

New code/contracts (all additive; `schemaVersion` stays 1; an old recorded manifest still parses in a test):
- `packages/contracts`: `test-case.ts` (test case and version contracts, shared plain-English validation). `enums.ts`: profile `keyboard`, build `cand-04`, failure reasons `not_keyboard_reachable`, `not_keyboard_activatable`, `unsupported_action`. `run.ts`: optional `StepObservation.keyboard` (focus sequence, activation key, activation effect) and `.targetSize`; up to 4 profiles per run.
- `packages/runner`: `keyboard.ts`, `target-size.ts`; `execute.ts` dispatches the keyboard profile. Only public read-only Playwright queries are used, and the existing integrity guard passes unchanged.
- `packages/analysis`: `plain-english.ts` (deterministic, browser-safe, subpath export `@releaselens/analysis/plain-english`); `compare.ts` gives an unsupported step its own note, `unsupported_action`, instead of `flow_compatibility`.
- `apps/api`: `/api/v1/test-cases` (list, get, get version, create, new version with a stale-base 409; built-ins read-only), a file-backed `FileTestCaseRepository` under `data/test-cases/`, and `GET /api/v1/runs?all=1`.
- `apps/web`: `TestCases`, `TestCaseEditor`, `Runs`, `VerdictHeader`, `ResultsMatrix`, `CheckCard`, `CheckTag`; NewComparison test case picker; nav with New comparison / Test cases / Runs.
- `apps/demo-store`: `cand-04` (keyboard-unreachable Place order).
- `playwright.config.ts` waits on `/health/ready` through the Vite proxy (all four services), which fixes a first-test HTTP 502 race seen once after the merge.
- `scripts/capture-pm-views.ts` (`pnpm demo:capture-pm`). `capture-demo.ts` waits on the new `.verdict-status` line.

Commands and actual verification outcomes (2026-11-24, darwin/arm64, Node 25.8.2, on `pm-platform` after all merges):
- `pnpm typecheck` → clean.
- `pnpm test` → 25 files / 238 tests passed. This includes `apps/web/test/components.test.tsx`, which Tavishi's entry couldn't run on Node 23.
- `pnpm test:e2e` → 9 passed: the 3 Phase 0 tests, 3 custom-target tests, 2 test-case tests (copy → edit → save v2 → run; plain-English validation blocks saving), and a new keyboard test (cand-04: mouse passes, keyboard fails, plain-English headline shown, zero `/safe/i` matches).
- `pnpm --filter @releaselens/web build` → built.
- `pnpm demo:capture-pm` (model calls off: `RL_DISABLE_DOTENV=1 RL_DATA_DIR=.capture-data`) → `docs/status/pm-report-cand04-keyboard.png`, `pm-report-cand02-standard.png`, `pm-test-case-editor.png`, `pm-runs-history.png`. Runs `run_mwumhsay_5a2207` (cand-04) and `run_mwumhv63_332686` (cand-02) are local only. Their explanations are the labelled deterministic summary, not live AI.
- No live model calls this session.

Known limitations:
- Test cases: a saved version is checked for shape, not proven on the baseline before it can be run (§6.3 validation evidence). A run doesn't record which test case and version it came from; it's traceable only by flow id and hash. No per-version author, no delete or archive.
- Keyboard: Tab only, no Shift+Tab (the guard forbids the `page.evaluate` needed to pick a direction; tab order wraps). No iframes. Two identical controls at the same spot could look like a cycle. A key press that changes nothing in the accessibility tree reads as "no effect". `not_keyboard_activatable` is tested only on a probe page and has no seeded demo candidate yet. This is not a screen-reader test, and the profile label says so.
- Target size: evidence only, never fails a step. The spacing exception is computed from geometry; the inline, user-agent, equivalent and essential exceptions are listed as not evaluated.
- Results view: the explanation and observation panels inside cards still use engineer wording. No screenshot drill-down from a matrix cell. Passed checks keep screenshots in a fold.
- Native 400% zoom is still not integrated (P1-01 plan in `docs/superpowers/plans/`, not started).
- Accessibility research for blind, low-vision and tremor users is in `docs/research/accessibility-testing-research.md` (WCAG 2.2 checks that automation can and can't support). Top next checks: pointer cancellation (2.5.2), accessibility-tree diff plus axe (4.1.2, 1.3.1), and text-spacing and forced-colors overrides.

Evidence paths or run IDs: `docs/status/pm-*.png`; run IDs above (local `.capture-data/`, gitignored).

Needs a person:
1. Tavishi: review and approve the `pm-platform` → `main` PR (code owner for all files).
2. A non-author clicks through Test cases → Run → Report → decision in a real browser (only automated E2E so far).
3. Confirm the final presentation date and grading in Canvas (the brief says Dec 4); assign owners A–E.

Next smallest task: seed a demo-store candidate whose "Place order" takes focus but ignores Enter (`not_keyboard_activatable`), then add pointer cancellation (SC 2.5.2) as evidence for tremor users.

---

Date / contributor: 2026-10-21 / Tavishi with Claude Code (Opus 5.5)
Current phase and task IDs: Custom targets — narrow early slice of P2-01 (flow input) on branch `custom-targets`, not merged. Phase 0 demo path unchanged. Decision: `docs/decisions/0004-custom-targets.md`.

What runs end to end now: the Phase 0 path above, plus **Your app**: on http://127.0.0.1:3000 pick "Your app", enter a baseline and candidate origin (localhost always; public hosts only if listed in `RL_ALLOWED_TARGET_HOSTS`), optional extra origins per side, and a flow JSON → the same runner, comparison, evidence, explanation and review, with the flow stored in the run, no demo-store fixture calls, and blocked origins listed in the report.

New code/contracts:
- `packages/contracts`: `CreateRunInput` and `Run.request` are `demo | custom` unions (old manifests = demo); `ExecutionAttempt.buildId` adds `custom`; optional `blockedOrigins`; `OptionsView.customTargets`; flow roles add `alert`, `status`.
- `packages/runner`: per-side `alsoAllow`, optional fixture session, `blockedOrigins` in results.
- `apps/api`: `target-urls.ts` (origin/allowlist/public-address checks, reachability probe), `fixture-values.ts` (`<ref>.local.json` loader, missing-key check), custom path in `run-job.ts` and `routes/runs.ts`, `RL_ALLOWED_TARGET_HOSTS` in config.
- `apps/web`: target switch, URL/extra-origin/flow fields with live flow validation; report shows URLs, the no-reset note and blocked origins.
- `fixtures/flows/testsmith-add-to-cart-v1.json`; `.gitignore` adds `fixtures/data/*.local.json`.

Commands and actual verification outcomes (2026-10-21, darwin/arm64, Node 23.3.0):
- `pnpm typecheck` → clean.
- `pnpm test` → 18 files / 136 tests passed. `apps/web/test/components.test.tsx` failed to start (undici/jsdom need a newer Node; also fails on 22.11; the same before this change). Not run here.
- `pnpm test:e2e` → 6 passed (3 original + 3 custom-target).
- Testsmith live runs (scratch data dir, not committed): run_mvicwcpp_bdd51d → observed regression at `added` in standard and reflow320 — candidate adds the item but shows no "Product added to shopping cart" confirmation; verified 2/2 in an unblocked browser. Earlier runs and what they showed are in decision 0004.

Known limitations: see decision 0004 (no recorder/editor/auth/hosting, DNS rebinding not prevented at browser level, target data not reset, cross-origin redirects blocked, web component tests not run on this machine).

Next smallest task: run `pnpm test` on Node 25 to cover the web component tests; then save run_mvicwcpp_bdd51d's equivalent as a recorded run if the team wants it in the demo.

---

Date / contributor: 2026-10-20 / Abhinav with Claude Code (Opus 5.5)
Current phase and task IDs: Phase 0. P0-01, P0-02, P0-03, P0-05, P0-06, P0-07, P0-08 built and tested. P0-04 built (evidence) plus native-zoom spike measured. P0-09 done as honest reflow labelling; native zoom not integrated. P0-10 partly done (smoke checks, recorded runs, demo script); human checks open (below). Branch `phase0-prototype`, not merged to `main`.

What runs end to end now: `pnpm dev:prototype` → open http://127.0.0.1:3000 → pick a candidate build and profiles → **Run comparison** → Playwright runs checkout in real Chromium on baseline (:4100) and candidate (:4101) with separate fixture sessions → step results, target facts and real screenshots saved under `data/runs/<runId>/` → deterministic comparison → explanation (live Claude Haiku with grounding validation when `.env` is configured, otherwise a labelled deterministic summary) → reviewer saves disposition/action/note → survives reload and API restart. Benign control shows "No regression detected in 1 completed comparison". Requested native 400% zoom is recorded as "Not executed — unsupported".

New code/contracts:
- `packages/contracts`: Zod contracts for flow DSL (navigate/activate/enterText/checkpoint/assertVisible), run manifest v1 (status, stage, progress, pairs, attempts, step observations, target facts, measurements, artifacts, findings, explanation provenance), reviews, FindingAnalysis (BUILD_PLAN §10.3) and the null-cause variant.
- `apps/demo-store`: one source, `baseline` + opaque `cand-01/02/03`; test-only `/__fixture/*` control routes.
- `packages/runner`: `executeFlow` (no force, no programmatic focus, no healing; exact-origin egress; failure classification; viewport screenshots before/after/failure; measured viewport), `PROFILES`, `flowHash`.
- `packages/analysis`: `classifyPair`, evidence bundle aligned by step, deterministic summary, AnthropicProvider (structured output), grounding validator, live explainer, spend guard.
- `apps/api`: ports `RunRepository`/`ArtifactStore`/`JobDispatcher` + file/local/in-process adapters, run job, routes per PROTOTYPE §3, interrupted-run recovery, recorded-run import.
- `apps/web`: comparison form, progress, coverage summary, timelines, aligned evidence, observation, explanation with provenance, review panel.
- Decisions: `docs/decisions/0001-phase0-stack.md`, `0002-native-zoom-spike.md`, `0003-explanation-guardrails.md`.

Commands and actual verification outcomes (2026-10-20, darwin/arm64, Node 25.8.2):
- `pnpm test:prototype` → Vitest 18 files / 128 tests passed, Playwright E2E 3 passed (regression → review → reload; benign control; reflow labelled honestly and zoom not claimed). Ports released afterwards.
- `pnpm typecheck` → clean.
- `pnpm analysis:smoke run_mvhbunys_ef6e83` → live_ai, complete, claude-haiku-5-5, 0 validation errors, 13.2 s.
- `pnpm spike:zoom` → all gating checks pass in headless Chromium 156.0.8078.4 (per-origin scope): getZoom 4, innerWidth 320, DPR 4, persists across navigation; cand-03 defect reproduces at native 400%. Evidence `docs/decisions/evidence/zoom-spike-headless-2026-10-21T00-00-37-960Z.json`.
- `pnpm demo:capture` → three UI runs; report screenshots in `docs/status/`.
- Estimated model spend to date: **$0.0114 of $10** (`data/ai-spend.jsonl`, gitignored, local to this machine; each machine with a key keeps its own ledger, so the Console limit is the team-wide cap).
- Final whole-branch review (fresh reviewer): verdict "with fixes"; 0 critical, 5 important + 1 regraded minor fixed with regression tests (deterministic summary for pre-existing failures, pending explanations after restart, billed-failure accounting in the spend guard, ledger untracked from git, cancel during analysis, demo store pinned to loopback). Deferred minors listed at the end.

Smoke checklist (PROTOTYPE_OCT22 §9) — observed by the build session:
- [x] `pnpm dev:prototype` starts API, UI, and both store versions.
- [x] `pnpm demo:reset` restores synthetic fixture state (tested with services up and down).
- [~] A baseline checkout completes — in real Chromium via the runner; **manual human checkout not yet done**.
- [x] The required candidate fails at the intended step through actual browser execution.
- [x] The report identifies the corresponding step and displays both real screenshots.
- [x] An explanation cites valid evidence and does not claim untested behaviour (validator; live Haiku outputs that guessed a code cause were rejected and shown as unavailable).
- [x] The benign candidate completes and is not labelled a confirmed regression.
- [x] A saved review survives refresh (E2E) and API restart (API test).
- [x] Stopped target server yields inconclusive/infrastructure error.
- [x] Missing model key does not break the report or produce fake AI output.
- [x] Profile labels distinguish native zoom from reflow emulation.
- [x] No mock adapter is active in the live presentation path (fakes exist only in tests).
- [ ] A second teammate can reproduce the demo from README instructions.

Known limitations / blocked external dependency:
- Native 400% zoom: spike passed on one laptop only; not a runner profile yet; screenshots under native zoom come back at CSS-pixel size (320×218) — must be fixed before integration (P1-01). Deployment-image check not done.
- Keyboard profile, axe, pixel diff, diff ingestion/code attribution, SSE, auth, PostgreSQL/Redis/S3: not in Phase 0 scope.
- Haiku sometimes proposes a code cause without a diff; prompt v2 + null-only schema now prevent it, verified on two live runs only.
- The spend guard is an estimate from a dated price table; set the Anthropic Console spend limit as the real cap.
- Node 25 only tested; Node 22/24 LTS untested until the second-machine check.
- Owner names not assigned.

Evidence paths or run IDs:
- Live runs (local `data/`, not committed): run_mvhcpcp5_78a9ee (cand-02 regression, live Haiku valid), run_mvhcprzi_786dab (cand-01 benign), run_mvhcpu0d_eef169 (cand-03 standard/reflow/zoom, reflow live Haiku valid).
- The same three are committed as recorded runs in `fixtures/recorded-runs/` (labelled recorded; AI labelled saved).
- Report screenshots: `docs/status/p0-regression-cand02-standard.png`, `p0-benign-cand01-standard.png`, `p0-reflow-cand03-three-profiles.png`.
- Zoom evidence: `docs/decisions/evidence/`.

Needs a person (not doable by the build session):
1. P0.3 gate: someone other than the author completes the UI workflow and reloads the saved review.
2. Manual baseline checkout at http://127.0.0.1:4100.
3. Native zoom human check in desktop Chrome (steps in docs/decisions/0002).
4. Second-machine startup from README; backup video; rehearsal with `docs/DEMO_SCRIPT.md`.
5. Set a $10 spend limit in the Anthropic Console; assign owner names; approve merging `phase0-prototype` to `main`.

Deferred review minors (not fixed in Phase 0):
- Cancel race: if a run finishes between the cancel request and the dispatcher, it can stay `cancelling`.
- Fixture dying after the last step is labelled `deployment_changed` instead of infrastructure (still inconclusive, no finding).
- Browser launch failure is labelled `fixture_error`.
- A future-version manifest returns a generic 500.
- `userImpact.evidenceIds` may be empty (observations already require ≥1 citation).
- Reflow screenshots are viewport-only, so the hidden button's absence below the fold is not visible; consider full-page capture in P1.
- No test yet closes a fixture server mid-run (reasoned, not tested).

Next smallest buildable task: P1-01 — integrate native zoom as the `zoom400` runner profile (per-origin extension path from 0002) with per-execution getZoom/width verification and device-scale screenshots.
