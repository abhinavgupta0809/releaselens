# Evaluator-only ground truth

These files describe what each opaque candidate build changes and the expected comparison per profile.

They are for evaluators and tests that score results. They must never be imported or read by `packages/runner`, `packages/analysis`, `apps/api/src`, or anything under `prompts/`, and their text must never reach a model request. `apps/api/test/integrity.test.ts` enforces the import rule; `packages/analysis/test/explain.test.ts` checks that prompts contain none of these descriptions.

`expectedFinding` gives, per profile where a regression is expected, the gold `proposedCategory` and `proposedImpact` that the eval harness (`eval/scripts`) scores the model against (EVALUATION_PLAN §9.3, M4 and M5). Only `eval/scripts/lib/score.ts` reads this file; the case and call modules must not, and `eval/test/integrity.test.ts` checks that. Every label is a draft until a second person reviews it.

`p1-scenarios.json` labels cand-08 to cand-19 (decision 0012). `eval/scripts/lib/model-score.ts` and `eval/scripts/publish.ts` also read ground truth; `models.ts`, `judge.ts`, `detect.ts` and `freeze-demo.ts` must not.
