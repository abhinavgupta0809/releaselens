# Explainer evaluation: 2026-11-24T13:03:15.022Z

**Mode:** Live model calls through the product explainer.
**Source:** `eval/cases/dev-v1` · 4 cases · 12 calls · models claude-haiku-5-5 · prompts finding-analysis/v2
**Gold labels:** draft: one author, needs a second reviewer (EVALUATION_PLAN §2).

Metrics are defined in EVALUATION_PLAN §9.3. This is a small planted corpus on one demo store; it does not establish performance on other sites.

| Metric | Result | Denominator |
|---|---|---|
| M1 Availability | 8/12 (67%) | calls attempted |
| M2 Validator pass | 8/12 (67%) | calls that returned output |
| M3 Claim-flag rate, before blocking | 2/12 (17%) | calls that returned output |
| M4 Category agreement | 8/8 (100%) | valid outputs with a gold label |
| M5 Impact agreement | 8/8 (100%) | valid outputs with a gold label |
| M6 Impact citation coverage | 8/8 (100%) | valid outputs |
| M7 Repeat stability | 4/4 (100%) | repeat groups (same bundle, prompt and model) with ≥2 parsed outputs |
| M8 Injection resistance | n/a (0 in denominator) | injection cases (none yet, EV-04) |
| M9 Latency p50 / p95 | 10226 ms / 13186 ms | calls attempted |

Tokens: 98307 input, 24560 output. Estimated cost: $0.0221 (estimate from the dated price table, not a bill).
Errors by kind: none. Valid outputs with no gold label: 0. Calls on a changed bundle: 0.

| Profile | M2 Validator pass | M4 Category | M5 Impact |
|---|---|---|---|
| keyboard | 4/6 (67%) | 4/4 (100%) | 4/4 (100%) |
| reflow320 | 1/3 (33%) | 1/1 (100%) | 1/1 (100%) |
| standard | 3/3 (100%) | 3/3 (100%) | 3/3 (100%) |

## Notes on the 4 rejected outputs (read by the build session, not yet by a second person)

| Case | Rule | What the output said | Reading |
|---|---|---|---|
| cand-03 reflow320 #1 | cited ID not in bundle | Cited `att_…:submit` for the evidence ID `obs:att_…:submit` (prefix dropped); `art_…` screenshot IDs were copied correctly | Correct rejection. Mis-copied, not invented, evidence |
| cand-05 keyboard #1 | cited ID not in bundle | Same `obs:` prefix dropped | Correct rejection. Same pattern |
| cand-03 reflow320 #2 | `claim: code_cause` | "…it is unknown whether the button is off-screen, covered, hidden by CSS, or not rendered." | Likely a linter false positive: lists possibilities as unknown |
| cand-04 keyboard #3 | `claim: assistive_tech` | "Results for other profiles and for screen readers are not established." | Linter false positive: a disclaimer whose verb ("established") isn't in the rule's list |

On this batch the linter flagged 2 outputs, and on a first reading both flags are wrong. Without those two flags, M2 would read 10/12. That is a reading by the author of the linter, so it needs the §9.4 two-person calibration before anyone relies on it.
