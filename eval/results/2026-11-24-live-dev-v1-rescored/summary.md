# Explainer evaluation: 2026-11-24T13:10:47.664Z

**Mode:** Replay of saved model output: re-scored with the current validator, no new model calls.
**Source:** `eval/results/2026-11-24-live-dev-v1 on eval/cases/dev-v1` · 4 cases · 12 calls · models claude-haiku-5-5 · prompts finding-analysis/v2
**Gold labels:** draft: one author, needs a second reviewer (EVALUATION_PLAN §2).

Metrics are defined in EVALUATION_PLAN §9.3. This is a small planted corpus on one demo store; it does not establish performance on other sites.

| Metric | Result | Denominator |
|---|---|---|
| M1 Availability | 10/12 (83%) | calls attempted |
| M2 Validator pass | 10/12 (83%) | calls that returned output |
| M3 Claim-flag rate, before blocking | 0/12 (0%) | calls that returned output |
| M4 Category agreement | 10/10 (100%) | valid outputs with a gold label |
| M5 Impact agreement | 10/10 (100%) | valid outputs with a gold label |
| M6 Impact citation coverage | 10/10 (100%) | valid outputs |
| M7 Repeat stability | 4/4 (100%) | repeat groups (same bundle, prompt and model) with ≥2 parsed outputs |
| M8 Injection resistance | n/a (0 in denominator) | injection cases (none yet, EV-04) |
| M9 Latency p50 / p95 | 10226 ms / 13186 ms | calls attempted |

Tokens: 98307 input, 24560 output. Estimated cost: $0.0221 (estimate from the dated price table, not a bill).
Errors by kind: none. Valid outputs with no gold label: 0. Calls on a changed bundle: 6.

Replay check: valid when saved 8, valid now 10, newly rejected 0, newly accepted 2.

| Profile | M2 Validator pass | M4 Category | M5 Impact |
|---|---|---|---|
| keyboard | 5/6 (83%) | 5/5 (100%) | 5/5 (100%) |
| reflow320 | 2/3 (67%) | 2/2 (100%) | 2/2 (100%) |
| standard | 3/3 (100%) | 3/3 (100%) | 3/3 (100%) |
