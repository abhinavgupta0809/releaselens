# Explainer evaluation: 2026-11-24T13:16:04.883Z

**Mode:** Live model calls through the product explainer.
**Source:** `eval/cases/dev-v1` · 4 cases · 12 calls · models claude-haiku-5-5 · prompts finding-analysis/v3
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
| M9 Latency p50 / p95 | 5420 ms / 11552 ms | calls attempted |

Tokens: 96516 input, 16172 output. Estimated cost: $0.0177 (estimate from the dated price table, not a bill).
Errors by kind: none. Valid outputs with no gold label: 0. Calls on a changed bundle: 6.

| Profile | M2 Validator pass | M4 Category | M5 Impact |
|---|---|---|---|
| keyboard | 5/6 (83%) | 5/5 (100%) | 5/5 (100%) |
| reflow320 | 3/3 (100%) | 3/3 (100%) | 3/3 (100%) |
| standard | 2/3 (67%) | 2/2 (100%) | 2/2 (100%) |

## Compared with the v2 batch (same 4 cases × 3 repeats, `eval/results/2026-11-24-live-dev-v1`, re-scored under the same linter in `…-rescored`)

| | v2 (re-scored) | v3 |
|---|---|---|
| Valid | 10/12 | 10/12 |
| Cited IDs not in the bundle | 2 (`obs:` prefix dropped) | **0** |
| Schema rejections | 0 | 2 (7 observations; the schema allows 6) |
| Claim flags | 0 | 0 |
| Latency p50 / p95 | 10226 / 13186 ms | 5420 / 11552 ms |
| Estimated cost | $0.0221 | $0.0177 |

Short labels removed the mis-copied citations in this batch. A different rejection appeared: the observation limit (max 6) is enforced by the validator but is stated nowhere in the prompt, and the API did not enforce it. Twelve calls on four development cases can't show whether that is a v3 effect or chance. The keyboard cases ran on the new bundle with Tab stops (`bundleChanged`), so v2 and v3 differ in evidence as well as prompt for those 6 calls.
