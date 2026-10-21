# Prompt disclosure

The course requires full disclosure of prompts used in the application, development, fixture generation and analysis. Secret values are never recorded here.

## Application prompts (sent to the model at runtime)

| Version | Files | Status |
|---|---|---|
| finding-analysis/v1 | `prompts/finding-analysis/v1/system.txt`, `user.txt` | Verbatim from BUILD_PLAN §10.4. Used for the first three live calls on 2026-10-20. |
| finding-analysis/v2 | `prompts/finding-analysis/v2/system.txt`, `user.txt` | v1 plus one line: "If CODE CONTEXT is none, set suggestedCause to null." Current. See `prompts/finding-analysis/CHANGELOG.md` and docs/decisions/0003. |

Every live call stores its exact rendered system and user text, image IDs and hashes, raw model output and validation result in `data/runs/<runId>/model-calls/<findingId>.json` (recorded runs keep theirs under `fixtures/recorded-runs/`). The structured-output JSON schema sent with each call is derived from `AnalysisResponseNoCauseSchema` / `AnalysisResponseSchema` in `packages/contracts/src/analysis.ts`.

## Development prompts (Phase 0 build session, 2026-10-20)

Built with Claude Code (model: Claude Opus 5.5) in the repository, following `CLAUDE.md` and the planning documents. The planning package itself (BUILD_PLAN, PROTOTYPE_OCT22, BACKLOG, EVALUATION_PLAN, SOURCE_NOTES, START_HERE_PROMPT) was prepared before this session; its initial build prompt is in `docs/START_HERE_PROMPT.md`.

Team member's prompts in the build session, verbatim, in order (housekeeping messages about installing an unrelated plugin are omitted):

1. "Start the build for release lens."
2. "yes install pnpm, go native" (approving the written implementation plan `docs/superpowers/plans/2026-10-20-phase0-prototype.md` and inline execution)
3. "then set up env. i will set up mu claude api key. use haiku for api key work only. initial budget is 10 dollars only"
4. "also i am leaving for 2 hours. in my absence do the work that does not require my involvement"
5. "api key is there"
6. "after every milestone keep pushing progress to github so the others can see the progress"
7. "have you identified tasks which dont require my involvement and will take 2-3 hours to complete ?"

The assistant wrote the implementation plan, code, tests, fixtures (demo store builds, checkout flow, synthetic customer data) and these documents. Design rulings it made along the way are recorded in commit messages and `docs/decisions/`.

## Fixture generation

The demo store, its three candidate builds and the synthetic customer data ("Ada Testperson", "1 Synthetic Way, Testville") were written by the assistant from PROTOTYPE_OCT22 §4 within the prompts above; no separate generation prompt was used. Evaluator ground truth is in `eval/ground-truth/p0-cases.json` and is never sent to the model.
