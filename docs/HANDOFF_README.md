# ReleaseLens build package

A comprehensive implementation handoff for a **five-person, eight-week project**, with a **working prototype due 22 October 2026**. Based on the user's chosen HAII proposal and subsequent scope instructions.

## Read first

1. **PROTOTYPE_OCT22.md** — exactly what to build and demonstrate in the next 48 hours; assignments, gates, smoke tests, and presentation script.
2. **BUILD_PLAN.md** — complete product scope, architecture, contracts, replay/profiles, evidence, AI, API/jobs, GitHub, security, evaluation, ownership, and eight-week roadmap.
3. **BACKLOG.md** — ordered tasks and a working demo gate for every phase.
4. **EVALUATION_PLAN.md** — 24-scenario corpus, development/held-out split, measures, formative sessions, and developer pilot.
5. **SOURCE_NOTES.md** — source commitments, refinements, and assumptions.
6. **CLAUDE.md** — concise implementation instructions for the repository root.
7. **START_HERE_PROMPT.md** — copy/paste initial, resume, and milestone-review prompts.

## Use with Claude

Create or open the application repository. Copy BUILD_PLAN.md, PROTOTYPE_OCT22.md, BACKLOG.md, EVALUATION_PLAN.md, and SOURCE_NOTES.md into its `docs/` directory. Copy CLAUDE.md to the repository root, merging with existing project instructions if present. Paste the initial prompt from START_HERE_PROMPT.md into Claude.

Begin with **Phase 0**. It produces a real local comparison-and-review workflow with simple persistence. Subsequent phases add durable infrastructure, flow recording, collaboration, GitHub integration, and broader evaluation while retaining the working product.

Do not ask Claude to implement the entire eight-week roadmap in one undifferentiated pass. Use the phase gates and BUILD_STATUS.md handoff between sessions and contributors. If credentials are absent, the prototype still shows real execution evidence and clearly identifies which AI capability is pending.

## Main refinements

- Keep the chosen developer-facing ReleaseLens concept and its accessibility focus.
- Distinguish native browser zoom, reflow, and keyboard execution.
- Ground explanations and code hypotheses in actual evidence.
- Make incomplete testing, model outages, and false alarms visible.
- Evaluate both detection quality and the effect on human review decisions.
- Preserve a working end-to-end product at every phase.

This package is a plan, not application code or collected evaluation results. The official source references are in BUILD_PLAN.md. No synthetic result is presented as a measured outcome.
