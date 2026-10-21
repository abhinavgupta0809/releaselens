# Phase 0 demo script (22 October 2026)

Three minutes. Everything shown is a real local run unless a banner says "Recorded run".

## Before the presentation

```bash
pnpm install
pnpm e2e:install          # once per machine: Playwright's Chromium
pnpm dev:prototype        # wait for "ReleaseLens prototype is ready"
pnpm demo:reset           # in a second terminal: clears fixture sessions
```

Open http://127.0.0.1:3000. The terminal running `dev:prototype` prints `Explanation mode:` — either `live (claude-haiku-5-5, …)` if `.env` has a key and budget, or `deterministic evidence summary` if not. Say which one is active.

Candidate builds are deliberately opaque in the product. For the presenter only:

| Build | What to expect |
|---|---|
| Candidate build 01 | harmless styling change — benign control |
| Candidate build 02 | checkout blocked: Place order stays disabled |
| Candidate build 03 | fine at standard size; Place order disappears at a 320px-wide viewport |

## Script

**0:00–0:25 — the problem.** A change can leave a page looking almost the same while breaking a user's task, or break it only under one interaction condition.

**0:25–0:55 — start a real comparison.** Choose *Candidate build 02*, keep *Standard pointer · 1280×960 viewport · 100% zoom*, click **Run comparison**. Point at the status line: it reports real stages and "N of 2 browser executions finished", not a fake progress bar. Playwright is driving Chromium through checkout on both builds with separate fixture sessions.

**0:55–1:45 — the evidence.** In the report:
- Timelines: baseline passed every step; candidate failed at `submit` ("target disabled"); `success` is **Not executed**, not passed.
- Screenshots aligned on the same step: candidate before/at failure next to the baseline before the step. The baseline's success screen is shown separately as "Baseline transition (after this step)".
- Observation: recorded facts (1 visible match, enabled: no). This is browser data, not model output.
- Explanation: point at its label — *Live AI explanation · claude-haiku-5-5* or *Deterministic evidence summary — live AI analysis not configured.* Each claim links to evidence. "Suggested cause: none — no code diff was supplied." Mention that the validator rejected two earlier model answers that guessed a code cause (docs/decisions/0003).

**1:45–2:15 — human decision and the control.** Choose *Confirmed regression* + *Fix before release*, add a note, **Save review**, then reload the page — the review is still there (it also survives an API restart). Go back, run *Candidate build 01*: "No regression detected in 1 completed comparison". A visual difference is not automatically a regression, and there is no "safe to release" verdict.

**2:15–3:00 — honest scope.** Optionally show *Candidate build 03* with all three profiles: standard passes, *Reflow emulation · 320×240 (not native browser zoom)* shows the regression, and *Native 400% browser zoom* reads **Not executed — unsupported**. The native-zoom spike works in headless Chromium on a laptop (docs/decisions/0002) but is not integrated yet. Next phase: verified zoom and keyboard profiles, durable jobs, then flow authoring and PR integration.

Do not claim the eight-week system is built, that the app is accessible or safe to release, or that a screen reader was tested.

## Fallback if a live run fails or is slow

The recent-runs list on the home page includes three **recorded** real runs (`fixtures/recorded-runs/`, imported when the API starts). Their reports carry the banner *"Recorded run from … — not a live execution"* and their AI text is labelled *Saved AI output (recorded run)*. Say that you are switching to a recording.

- `run_mvhcpcp5_78a9ee` — Candidate build 02, standard: observed regression
- `run_mvhcprzi_786dab` — Candidate build 01, standard: no detected regression
- `run_mvhcpu0d_eef169` — Candidate build 03, standard + reflow320 + zoom400

If ports are stuck after a crash: `pnpm demo:stop`.
