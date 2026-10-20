# Evaluator-only ground truth

These files describe what each opaque candidate build changes and the expected comparison per profile.

They are for evaluators and tests that score results. They must never be imported or read by `packages/runner`, `packages/analysis`, `apps/api/src`, or anything under `prompts/`, and their text must never reach a model request. `apps/api/test/integrity.test.ts` enforces the import rule; `packages/analysis/test/explain.test.ts` checks that prompts contain none of these descriptions.
