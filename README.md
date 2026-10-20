# ReleaseLens

ReleaseLens runs the same user task on two versions of a web app, a baseline and a candidate, under different interaction conditions (standard pointer, keyboard only, native 400% zoom, 320px reflow). It then shows a developer what actually happened, the screenshots and browser evidence behind it, and an AI explanation they can confirm, challenge, or dismiss.

The question it answers: did this change make an important task harder or impossible under the conditions we tested, and what's the evidence?

Human-AI Interaction course project. Five people, eight weeks.

## Status

**Planning done. Build starts Oct 20, 2026.** No application code yet.

The first milestone is a working prototype on **Oct 22, 2026** (Phase 0): one checkout flow, real Playwright runs on both versions, real screenshots, an explanation with visible provenance, a review decision that survives refresh, and a harmless-change control.

Live progress: [`docs/BUILD_STATUS.md`](docs/BUILD_STATUS.md).

## Read these first

| File | What it is |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Implementation and integrity rules for anyone (or any Claude session) writing code here |
| [`docs/PROTOTYPE_OCT22.md`](docs/PROTOTYPE_OCT22.md) | Phase 0: what to build and demo in 48 hours, owner assignments, gates, smoke checklist, 3-minute script |
| [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) | Full product scope, architecture, contracts, profiles, AI, GitHub, security, eight-week roadmap |
| [`docs/BACKLOG.md`](docs/BACKLOG.md) | Ordered task IDs per phase with acceptance checks |
| [`docs/EVALUATION_PLAN.md`](docs/EVALUATION_PLAN.md) | 24-scenario benchmark, dev/held-out split, developer pilot design |
| [`docs/SOURCE_NOTES.md`](docs/SOURCE_NOTES.md) | How the plan traces back to the chosen proposal |
| [`docs/START_HERE_PROMPT.md`](docs/START_HERE_PROMPT.md) | Copy/paste prompts: initial build, resume, milestone review |
| [`docs/HANDOFF_README.md`](docs/HANDOFF_README.md) | The original README of the planning package |

## Owners

Roles from the plan. Put real names in at kickoff.

| Role | Owns |
|---|---|
| A: Product/UI | Comparison form, report, evidence viewer, review controls |
| B: Runner/fixtures | Demo store variants, checkout DSL, Playwright replay |
| C: Accessibility/evidence | Native zoom spike, reflow profile, evidence capture |
| D: AI/evaluation | Model adapter, prompt, grounding validator, eval design |
| E: API/integration | Workspace, local repositories, job dispatch, startup scripts |

## Commands

Planned for Phase 0, not built yet:

```text
pnpm dev:prototype   # API, UI, baseline and candidate stores
pnpm demo:reset      # restore synthetic fixture state
pnpm test:prototype  # critical path, benign control, review persistence
```
