# ReleaseLens implementation instructions

This file belongs at the root of the application repository. If that repository already has CLAUDE.md, merge these instructions with its applicable conventions rather than overwriting unrelated guidance.

## Product and priorities

Build ReleaseLens: compare the same user task across baseline/candidate web builds, including accessibility-related profiles, and provide evidence-backed AI explanations for human review.

This is an eight-week, five-person project. The immediate milestone is a working prototype for **22 October 2026**. Read these files:

1. `docs/PROTOTYPE_OCT22.md` — first-phase scope and gate.
2. `docs/BUILD_PLAN.md` — full architecture, contracts, product and quality requirements.
3. `docs/BACKLOG.md` — phase/task order and ownership.
4. `docs/EVALUATION_PLAN.md` — evaluation integrity and procedures.
5. `docs/SOURCE_NOTES.md` — source commitments and refinements.

Implement vertical slices. The first slice must run from UI to real Playwright execution, evidence, explanation, and a persisted review. Every phase must retain that path and end with a demonstrable product. Do not front-load authentication, Redis, cloud deployment, or general flow recording before the prototype works.

## First phase

Use React/Vite, Fastify, shared TypeScript/Zod contracts, local persistence/artifacts, one job slot, and local controlled app variants. Establish `RunRepository`, `ArtifactStore`, and `JobDispatcher` interfaces for later adapters. Keep setup reproducible with `pnpm dev:prototype`, `pnpm demo:reset`, and `pnpm test:prototype`.

Required prototype: one checkout journey; actual baseline success and candidate failure; real screenshots; benign control; explanation with visible provenance; review decision survives refresh. Try native zoom in parallel, but label a 320px viewport as reflow and record native zoom as incomplete if verification fails.

## Integrity rules

- Browser execution records are authoritative observations. Model output cannot rewrite them.
- Use identical versioned flow semantics and isolated fixture data on each side.
- Never force clicks, programmatically focus, or silently heal locators to hide an accessibility failure.
- Verify native browser zoom; CSS zoom, device scale, and narrow viewport are not substitutes for a native-zoom claim.
- Keyboard runs use real key traversal/activation; unsupported actions are explicit.
- Align evidence by logical step/state/profile. Unexecuted steps are not passed steps.
- Model claims cite actual supplied evidence. Code causes are hypotheses unless independently established.
- No key or provider failure means visibly unavailable AI analysis or a labeled deterministic summary, not fabricated AI output.
- Fixture/saved outputs are labeled and separated from live performance measurements.
- Keep evaluator ground truth and descriptive defect labels out of runner/model inputs.
- Persist original model output and later human corrections as different revisions.
- Do not claim release safety, full accessibility conformance, screen-reader usability, or benchmark/pilot success without the necessary evidence.

## Engineering rules

Inspect the existing repository and applicable instructions first. Reuse its compatible structure. Pin verified dependencies; do not invent API/model versions. Keep secrets server-side and out of logs, screenshots, prompts, and Git. Use synthetic test data.

Phase 0 is local and single-user with exact fixture-origin restrictions. Hosted/multi-tenant access requires the target isolation, egress, authorization, and artifact controls in the main plan. Never execute uploaded test scripts or code from a diff.

Use strict shared contracts and small coherent modules. Preserve old run manifests through versioned migration. Tests should cover user-visible correctness, isolation, and meaningful failure modes. Fix failures before claiming a phase complete.

At the end of each implementation session, update `docs/BUILD_STATUS.md` with current phase/task IDs, what runs end to end, changed contracts, actual commands/results, limitations, evidence paths/run IDs, and the next smallest task. Record scope changes in `docs/decisions/` and prompts used in `docs/prompt-disclosure.md`.

If credentials or another external dependency are unavailable, complete independent work, document the exact blocked feature, and keep the rest demonstrable. Never call a mock a completed integration.

## Completion behavior

For a requested phase, implement it, run its acceptance checks, repair relevant failures, and provide exact start/demo commands plus actual outcomes. Keep a concise progress log. Continue to the next authorized task when appropriate; do not rewrite the full architecture at every session.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues for `abhinavgupta0809/releaselens` (via `gh`); `docs/BACKLOG.md` remains the authoritative phase/task order. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the repo root; decision records in `docs/decisions/` (not `docs/adr/`; wherever a skill says `docs/adr/`, use `docs/decisions/`). See `docs/agents/domain.md`.
