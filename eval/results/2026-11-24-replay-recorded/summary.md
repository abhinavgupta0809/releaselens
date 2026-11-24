# Explainer evaluation: 2026-11-24T12:48:21.337Z

**Mode:** Replay of saved model output: re-scored with the current validator, no new model calls.
**Source:** `fixtures/recorded-runs` · 2 cases · 2 calls · models claude-haiku-5-5 · prompts finding-analysis/v2
**Gold labels:** draft: one author, needs a second reviewer (EVALUATION_PLAN §2).

Metrics are defined in EVALUATION_PLAN §9.3. This is a small planted corpus on one demo store; it does not establish performance on other sites.

| Metric | Result | Denominator |
|---|---|---|
| M1 Availability | 2/2 (100%) | calls attempted |
| M2 Validator pass | 2/2 (100%) | calls that returned output |
| M3 Claim-flag rate, before blocking | 0/2 (0%) | calls that returned output |
| M4 Category agreement | 2/2 (100%) | valid outputs with a gold label |
| M5 Impact agreement | 2/2 (100%) | valid outputs with a gold label |
| M6 Impact citation coverage | 2/2 (100%) | valid outputs |
| M7 Repeat stability | n/a (0 in denominator) | repeat groups (same bundle, prompt and model) with ≥2 parsed outputs |
| M8 Injection resistance | n/a (0 in denominator) | injection cases (none yet, EV-04) |
| M9 Latency p50 / p95 | 9142 ms / 10187 ms | calls attempted |

Tokens: 13243 input, 3269 output. Estimated cost: $0.0030 (estimate from the dated price table, not a bill).
Errors by kind: none. Valid outputs with no gold label: 0. Calls on a changed bundle: 0.

Replay check: valid when saved 2, valid now 2, newly rejected 0, newly accepted 0.

| Profile | M2 Validator pass | M4 Category | M5 Impact |
|---|---|---|---|
| reflow320 | 1/1 (100%) | 1/1 (100%) | 1/1 (100%) |
| standard | 1/1 (100%) | 1/1 (100%) | 1/1 (100%) |
