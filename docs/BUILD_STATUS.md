# Build status

Update this at the end of every implementation session (template in `BACKLOG.md`).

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
