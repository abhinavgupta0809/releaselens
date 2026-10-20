# ReleaseLens implementation backlog

This is an ordered, buildable backlog for five people over eight weeks. P0 is due 22 October 2026. Each phase extends a running application and ends in a product demonstration. Do not start with a large collection of disconnected service stubs.

Owner codes: A product/UI; B runner/recording; C accessibility/evidence; D AI/evaluation; E platform/GitHub. Assign actual names at kickoff. A task is complete only when its acceptance check works and its evidence/commands are recorded in `docs/BUILD_STATUS.md`.

## Phase 0 — October 22 prototype

Detailed specification: `PROTOTYPE_OCT22.md`.

| ID | Owner | Task | Depends on | Acceptance |
|---|---|---|---|---|
| P0-01 | E + all | Minimal workspace, shared types, local adapters and startup commands | None | Every teammate starts the same UI/API/store services |
| P0-02 | B | Baseline store and three opaque candidate variants | P0-01 | Manual baseline checkout works; defects and control are independently reproducible |
| P0-03 | B | Checkout DSL, reset, replay, final assertion | P0-02 | Actual baseline/candidate execution yields correct observable outcomes |
| P0-04 | C | Step evidence, paired screenshots, native zoom spike | P0-02 | Artifacts have stable IDs; zoom capability is measured and documented |
| P0-05 | E | Create/status/artifact/review endpoints and one job slot | P0-01 | API persists manifests and review events; refresh/restart is honest |
| P0-06 | A | Comparison form, progress, report, screenshot viewer | P0-01,05 | UI drives actual execution and shows actual artifacts |
| P0-07 | D | Structured live AI request and grounding validation | P0-03,04 | Valid evidence references; missing key/outage is clearly labeled |
| P0-08 | A + E | Review decisions, action, note, persistence | P0-05,06 | Save then refresh retains the review |
| P0-09 | C + B | Narrow-condition run and profile labeling | P0-03,04 | Native zoom or reflow label matches measured behavior |
| P0-10 | All | Smoke checks, second-machine startup, backup real run/video | P0-06..09 | Three-minute demonstration succeeds with benign control and truthful limitations |

**Runnable gate:** UI → real browser comparison → evidence → explanation → saved review. No auth/Redis/GitHub dependency. Follow the scope freeze in the prototype specification.

## Phase 1 — dependable core, remainder of week 1 through week 2

| ID | Owner | Task | Depends on | Acceptance |
|---|---|---|---|---|
| P1-01 | C | Finish native zoom validation in selected deployment image | P0-04 | getZoom/viewport evidence through navigation; manual reproduction |
| P1-02 | B + C | Keyboard semantic executor and focus sequence | P0-03 | Tab/Enter/Space execution detects seeded keyboard defect without programmatic focus/click |
| P1-03 | C | Comparison categories, alignment and axe changes | P0-04 | Regression/pre-existing/improvement/inconclusive cases classified with supporting facts |
| P1-04 | E | PostgreSQL schema/repositories, prototype manifest import | P0-05 | Existing run imports; new run/review roundtrip; no data discarded silently |
| P1-05 | E + B | BullMQ/outbox and worker separation | P1-04 | Retry, crash, cancellation and duplicate delivery preserve one logical result |
| P1-06 | E | S3-compatible artifact adapter | P1-04 | Originals and hashes preserved; denied/expired artifact states handled |
| P1-07 | D | Analysis states, caching, usage, provider failure tests | P0-07,P1-03 | Analysis failure preserves task evidence; cache scoped to exact bundle/workspace |
| P1-08 | A | Complete report states and profile matrix | P1-03..07 | No incomplete/unsupported profile appears passed |
| P1-09 | B + C | Baseline repeatability check and deterministic fixtures | P1-01,02 | Ten repeat runs per core profile with unexplained failures resolved or disclosed |

**Runnable gate:** the same P0 product now survives restart/retry and runs standard, keyboard, native zoom, and reflow with honest results. Re-run the P0 demonstration after each adapter migration.

## Phase 2 — authoring and first user feedback, week 3

| ID | Owner | Task | Depends on | Acceptance |
|---|---|---|---|---|
| P2-01 | A + B | Flow editor and immutable versions | P1 | Save/edit/validate a new supported flow with no runner code changes |
| P2-02 | B | Scoped recorder extension: capture supported actions | P2-01 | Recording produces a valid draft with semantic targets and no password values |
| P2-03 | A + B | Assertion picker, import review, secret references | P2-02 | User confirms success condition and baseline validation before activation |
| P2-04 | E | Authentication, memberships, tenant-scoped repositories | P1-04 | Owner/reviewer/viewer permissions and cross-tenant tests pass |
| P2-05 | A + E | Accessible report navigation and artifact authorization | P2-04 | Viewer can inspect; cannot run/edit; unauthorized artifacts/SSE denied |
| P2-06 | D + A | Formative pilot 1 | P1-08 | A nonauthor completes the review task; friction is logged and fixes chosen |
| P2-07 | C + D | Expand fixture cases and independent labels | P1-03 | At least half the final corpus verified by two people |

**Runnable gate:** a new user authors or records a supported flow, runs it, and reviews actual evidence. The original sample remains usable.

## Phase 3 — collaboration and real PR integration, week 4

| ID | Owner | Task | Depends on | Acceptance |
|---|---|---|---|---|
| P3-01 | E | GitHub App install, raw-body signatures, delivery dedup | P2-04 | Invalid signatures rejected; duplicate deliveries create no duplicate run |
| P3-02 | E + B | Preview resolver and build/SHA pinning | P3-01 | Run waits for correct preview; stale/wrong origin rejected |
| P3-03 | E + A | Check Run and idempotent PR summary | P3-02 | Real PR receives correct SHA report; new commit cannot receive old-head approval |
| P3-04 | D | Bounded diff ingestion and cause hypotheses | P3-02 | Every cited file/line exists in supplied diff; no diff means no invented cause |
| P3-05 | A + E | Review queue, assignment, audit revisions | P2-04 | Two users collaborate; concurrent conflicting review returns a clear conflict |
| P3-06 | A + D | Formative pilot 2 and revisions | P3-04,05 | Report at least one design change grounded in observed feedback |

**Runnable gate:** open a real PR, wait for its preview, inspect the generated report, and have a second person save a review. Demonstrate one incorrect or uncertain AI suggestion being challenged.

## Phase 4 — breadth, security and benchmark freeze, week 5

| ID | Owner | Task | Depends on | Acceptance |
|---|---|---|---|---|
| P4-01 | B + C | Login/settings flows and second application | P2 | At least one flow transfers to a different UI/app; disclose any unsupported controls |
| P4-02 | C | Optional Firefox standard/keyboard and combined Chromium profile | P1-09 | Independently verified profiles; no assumed browser parity |
| P4-03 | E + B | Worker isolation, egress restrictions, quotas | P3 | Redirect/private-IP/tenant leakage tests pass before external beta |
| P4-04 | E | Retention, delete/export, recovery operations | P1-06 | Delete/expiry and interrupted-worker recovery behave honestly |
| P4-05 | A | Report export and comparable-run history | P3-05 | Export preserves coverage and provenance; history separates changed configurations |
| P4-06 | D + C | Freeze 24 cases, split, prompts, annotation rubric | P2-07,P4-01 | Ground truth excluded from model payloads; versioned freeze manifest saved |
| P4-07 | D + A | Pilot stimuli, counterbalancing, session instrumentation | P3-06,P4-06 | Practice session validates timers/order and no repeated case per participant |

**Runnable gate:** hosted beta completes multiple real flows, survives a recovery test, and generates a reproducible benchmark report. Freeze evaluation before tuning on held-out results.

## Phase 5 — evaluated core release, week 6

| ID | Owner | Task | Depends on | Acceptance |
|---|---|---|---|---|
| P5-01 | C + D | Run frozen technical benchmark and claim annotation | P4-06 | Publish actual counts, misses, unsupported cases and uncertainty |
| P5-02 | A + D | Comparative developer pilot | P4-07 | Real consented sessions, frozen cases, valid timing, debriefs |
| P5-03 | All | Fix critical product/reliability defects | P5-01,02 | Relevant regression checks pass; changed outputs are versioned |
| P5-04 | E + B | Clean install and submission export | P4-04 | Another machine reproduces setup and sample report |
| P5-05 | All | Core release walkthrough | P5-03,04 | Demonstrates PR-to-review, different profiles, benign control, and limitations |

**Runnable gate:** a complete, evaluated core product. Results do not need to be positive to count as completed work.

## Phase 6 — course refinement, week 7

Implement the highest-impact pilot fixes. Finalize the paper, supporting artifacts, contribution record, and walkthrough. Add evidence questions, combined profiles, or baseline promotion polish only after core release gates pass. Preserve pre-change study stimuli and results so changes do not rewrite the evaluation.

**Runnable gate:** the final course demo works from a clean environment, and every reported result is supported by saved material.

## Phase 7 — portfolio release, week 8

Polish onboarding and errors, document architecture and tradeoffs, improve the second-app example, publish a coherent demonstration, and finish the operations runbook. Add expansion features according to remaining capacity and explicit product decisions.

**Runnable gate:** a recruiter's or teammate's first use succeeds, and a developer can reproduce the project without the authors narrating every step.

## Session and phase completion template

After each session, update `docs/BUILD_STATUS.md`:

```text
Date / contributor:
Current phase and task IDs:
What runs end to end now:
New code/contracts:
Commands and actual verification outcomes:
Known limitations / blocked external dependency:
Evidence paths or run IDs:
Next smallest buildable task:
```

At each phase gate, record the exact start/demo commands, one real run ID, a screenshot or short video, passed/failed checks, and the next phase. Do not mark a task done because only its interface or a mock exists.
