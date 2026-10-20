# Phase 0: working prototype for 22 October 2026

Prepared 20 October. This is the first build phase of an eight-week, five-person project. Its purpose is to demonstrate a real, complete product interaction early. All later phases extend it.

## 1. What must work at the presentation

A presenter opens ReleaseLens, chooses a prepared baseline and candidate, and clicks **Run comparison**. Playwright executes checkout on both real local app instances. The baseline completes; the candidate's incorrectly disabled Place order button prevents completion. ReleaseLens shows the failed step and screenshots, a short explanation supported by execution evidence, and controls to confirm/dismiss/investigate. A saved review survives refresh. A second run with a harmless spacing change completes without a regression verdict.

Show verified native 400% zoom and a zoom-specific defect if the spike succeeds. Otherwise show a separately labeled 320px reflow comparison and explain that actual browser-zoom validation is in progress. The core demonstration must work regardless of that spike.

**Prototype definition of done:** one complete UI → API → actual browser run → artifact capture → explanation → human review loop, plus a benign control. The prototype must never depend on fabricated results.

## 2. Freeze the first-phase scope

Build now:

- React/Vite UI with comparison form, progress, report, screenshot viewer, and review controls.
- Fastify API; shared TypeScript/Zod contracts.
- Two local demo app instances and three candidate variants: unchanged/benign, disabled submit, hidden-at-narrow-width submit.
- One explicit checkout flow with a final success assertion.
- Real Playwright execution, step results, viewport screenshots, and failure evidence.
- One concurrent comparison; local manifest/artifact/review persistence.
- Deterministic comparison rules and a single live AI explanation request if credentials are configured.
- Honest states for task blocked, runner error, analysis unavailable, and no detected regression.
- A clear demo script and a saved verified run for presentation recovery.

Build later: authentication, PostgreSQL/Redis/MinIO migration, team roles, the recording extension, flow editor, GitHub App, hosted public access, general-purpose crawling, screenshot overlays, code attribution beyond an optional supplied fixture diff, extensive analytics, and multiple browsers.

## 3. First-phase architecture

```text
React UI :3000
  -> Fastify API :3001
       -> one-job dispatcher -> Playwright runner
       -> data/runs/<runId>/manifest.json
       -> data/runs/<runId>/artifacts/*.png
       -> data/runs/<runId>/reviews.jsonl
       -> optional model adapter

Baseline fixture :4100
Candidate fixture :4101
```

All services bind to loopback. Allow only exact fixture origins. No arbitrary URLs, credentials, or external browsing. A single startup script launches the services and waits for health checks. Provide a visible sample project that needs no manual configuration.

Build the following interfaces early:

```ts
interface RunRepository {
  create(input: CreateRun): Promise<Run>;
  get(id: string): Promise<Run | null>;
  update(id: string, patch: RunPatch): Promise<void>;
  appendReview(id: string, review: ReviewInput): Promise<Review>;
}
interface ArtifactStore {
  put(input: ArtifactInput): Promise<ArtifactRef>;
  get(id: string): Promise<ArtifactRead>;
}
interface JobDispatcher {
  enqueue(runId: string): Promise<void>;
  cancel(runId: string): Promise<void>;
}
```

Local adapters use atomic manifest writes (write temporary file then rename), a single serialized writer for each run, and append-only review events. On API restart, mark previously running jobs interrupted/inconclusive; do not leave them spinning or pretend they completed. Later adapters preserve these contracts.

Prototype API:

- `POST /api/v1/projects/demo/runs`: validated variant, flow ID, and selected supported profiles; returns run ID.
- `GET /api/v1/runs/:id`: status plus report as it becomes available.
- `GET /api/v1/artifacts/:id/download`: serve a registered file by artifact ID, never by a user-provided path.
- `POST /api/v1/findings/:id/reviews`: save disposition, action, and note.
- `POST /api/v1/runs/:id/cancel`: cancel queued/running work and retain completed evidence.
- `GET /health/ready`: API and fixture readiness.

Polling every second is sufficient for this phase; SSE can follow. Return actual stage names and counts, not a fake percentage progress bar.

## 4. Demo application and defects

The demo store has a product list, cart, shipping form, review screen, and confirmation screen. Use local assets, fixed prices, fake customer details, and a simulated order stored per run/session. It must support a manual checkout before automating it.

Serve baseline and candidate as distinct builds/instances derived from the same source. The backend configuration selects an opaque candidate version before a run; the model sees the actual evidence and optional code diff, not the defect name. Reset both sides with separate fixture sessions.

Required cases:

| Case | Behavior | Expected report |
|---|---|---|
| Functional regression | Candidate incorrectly disables Place order when the cart contains an item | Baseline completes; candidate blocked at submit; screenshot and disabled-state evidence support the claim |
| Benign change | Candidate changes noninteractive spacing/decoration without obscuring content | Both complete; no task regression; visual change is not automatically an error |
| Reflow/zoom regression | At a narrow CSS viewport the candidate hides Place order through a media-query defect | Standard completes; narrow-profile fails; native zoom claim requires actual verified zoom |

The high-zoom defect should be simple and observable: a button becomes `display:none` under the erroneous media query. Avoid a clipping fixture that Playwright can silently repair by programmatically scrolling an overflow-hidden container. If automatic scrolling changes an otherwise unreachable state, record that limitation and do not claim it reproduces manual user access.

Ground truth lives in an evaluator-only manifest. The runner does not read expected outcomes or labels. The required success assertion checks an Order confirmed heading; a click alone is not success.

## 5. Prototype evidence and report

Capture at least the review state, immediately before submit, and success/failure. Prefer all named steps if inexpensive. Every screenshot records run, side, step, profile, and capture stage. Keep originals.

Report layout:

1. Baseline/candidate identity and actual executed profile.
2. Task result: baseline completed; candidate blocked/inconclusive/completed.
3. Step timeline with not-executed states after a failure.
4. Aligned baseline and candidate screenshots.
5. Observation: what happened, with a link to the failed action/assertion.
6. Explanation with its provenance: live AI, saved AI, deterministic summary, or unavailable.
7. Reviewer disposition and independent action.

Minimum review options: confirmed regression, false alarm, acceptable change, needs investigation. Actions: fix, backlog, no action, investigate. Persist the decision and show it after refresh.

Do not use a success screen from a later baseline step as if it were aligned with an earlier candidate screenshot. Show the baseline transition separately when explaining what failed.

## 6. AI integration for the first demo

Use the same model adapter and finding schema intended for the full project, with a smaller evidence bundle. One request should contain the task, profile, measured outcomes, before/after screenshots, disabled/visibility facts, and optionally the tiny relevant diff. Require existing evidence IDs in the response.

The short explanation should say what the user could not do and why the evidence supports that. A code cause remains a hypothesis. Validate citations and preserve execution facts.

If credentials are missing, show: **Deterministic evidence summary — live AI analysis not configured.** Continue building the real runner/report. If a provider request fails, show **AI explanation unavailable** with the existing screenshots and observations. Do not use a generic canned response and label it AI.

A saved real model response can be used for a recorded fallback demonstration only with its original matching evidence and an obvious recorded-run label.

## 7. Five-person assignment for the next 48 hours

| Person | First deliverable | Integration handoff |
|---|---|---|
| A: Product/UI | A form, report skeleton using the agreed schema, evidence viewer, review controls | Wire to actual API by hour 16; no mock dependency in final demo |
| B: Runner/fixtures | Functional store variants, checkout DSL, Playwright replay and final assertion | Save actual artifacts/manifests by hour 12 |
| C: Accessibility/evidence | Zoom spike, native-vs-reflow measurements, profile metadata and failure capture | Give B a profile adapter; give A verified labels by hour 20 |
| D: AI/evaluation | Analysis schema/prompt, model adapter, grounding validator, gold case review | First real analysis by hour 20 if key available; verify benign control |
| E: API/integration | Workspace skeleton, local repositories, job dispatch, startup/reset scripts | End-to-end run creation/status/artifact access by hour 12 |

One person should act as integration lead for each merge window. A and D may use clearly marked fixture JSON while waiting for the runner, but the presentation path must use real artifacts by the final gate.

## 8. Build sequence and gates

### P0.1 — foundation, first 4 hours

Agree shared types, routes, ports, directory structure, and the single checkout task. Start the actual baseline/candidate stores. Commit a README with commands. UI can load a comparison form. C begins the zoom spike independently.

**Gate:** all five can run the store manually and understand the same run schema.

### P0.2 — first real execution, hours 4-12

Implement reset, checkout replay, success assertion, screenshot capture, and file manifests. Add API create/status/artifact endpoints. Do not wait for AI or UI polish.

**Gate:** a command or API call runs both versions and produces real evidence of baseline success and candidate failure. The benign variant succeeds on both.

### P0.3 — first end-to-end product, hours 12-24

Wire the UI to actual runs. Show progress, evidence, short explanation, and review persistence. Add the live provider adapter and failure fallback. Align screenshots by stable step IDs.

**Gate:** someone other than the runner author completes the full workflow through the UI and reloads the saved review.

### P0.4 — accessibility and robustness, hours 24-36

Integrate verified native zoom if ready; otherwise add honestly labeled reflow320 and document the native-zoom spike result. Test the narrow-width defect and benign control. Handle a stopped fixture server, provider outage, cancellation, and API restart. Add readable empty/error states.

**Gate:** unsupported/incomplete work cannot appear as passed; the accessibility demonstration's label matches measured settings.

### P0.5 — demo freeze, hours 36-48

Freeze the presentation path. Run the smoke checklist on another teammate's machine, save a successful real run, record a short backup video, and rehearse. Fix only defects that affect the demonstration or integrity. Prepare a slide with completed work, current limitations, and the next phase.

**Gate:** clean startup, real run, benign control, persisted review, and truthful AI/profile labels work without developer intervention.

## 9. Smoke checklist

- [ ] `pnpm dev:prototype` starts API, UI, and both store versions.
- [ ] `pnpm demo:reset` restores synthetic fixture state.
- [ ] A baseline manual checkout completes.
- [ ] The required candidate fails at the intended step through actual browser execution.
- [ ] The report identifies the corresponding step and displays both real screenshots.
- [ ] An explanation cites valid evidence and does not claim untested behavior.
- [ ] The benign candidate completes and is not labeled a confirmed regression.
- [ ] A saved review survives refresh and API restart.
- [ ] Stopped target server yields inconclusive/infrastructure error.
- [ ] Missing model key does not break the report or produce fake AI output.
- [ ] Profile labels distinguish native zoom from reflow emulation.
- [ ] No mock adapter is active in the live presentation path.
- [ ] A second teammate can reproduce the demo from README instructions.

Implement `pnpm test:prototype` to cover the critical path, benign control, and review persistence. The native zoom spike has its own explicit capability check.

## 10. Three-minute presentation script

**0:00-0:25:** Explain the problem: a change can preserve the page's appearance while breaking a user's task or one interaction condition.

**0:25-0:55:** Show the prepared checkout flow and two actual versions. Start a comparison. Explain which profile is really being executed.

**0:55-1:45:** Open the result. Show the failing step, before/after screenshots, and the supporting action/DOM evidence. Explain the model's role and any uncertainty.

**1:45-2:15:** Confirm or challenge the finding and save a decision. Open the harmless-change result to show that a difference is not automatically a regression.

**2:15-3:00:** Show what is implemented, what remains incomplete, and the next working phase: reliable zoom/keyboard execution, durable jobs, then authoring and PR integration. Use a saved real run if the live run is still finishing; label that switch clearly.

Do not claim the entire eight-week system is built. Show the actual repository, running app, real artifacts, a small test result, and the dated roadmap as evidence of progress.

## 11. How this code grows

| Prototype component | Later evolution |
|---|---|
| FileRunRepository | PostgreSQL implementation behind the same contract |
| LocalArtifactStore | Private S3-compatible storage with authorization and retention |
| InProcessDispatcher | Durable BullMQ stages and transactional outbox |
| Prepared checkout flow | Flow editor, recorder, versioning, and baseline validation |
| Local URLs | Approved project environments and SHA-pinned preview deployments |
| Single reviewer | Workspace membership, review assignment, audit history |
| One explanation request | Bounded multi-signal analysis, attribution, caching, evaluation |
| Three examples | Frozen 24-scenario benchmark and developer pilot |

The UI, shared contracts, flow interpreter, profile code, evidence format, prompt adapter, and review semantics are intended to survive the transition. Replace adapters incrementally and keep the previous demo working after every migration.
