# Explainer evaluation: 2026-11-24T13:29:42.304Z

**Mode:** Live model calls through the product explainer.
**Source:** `eval/cases/dev-v2` · 5 cases · 15 calls · models claude-haiku-5-5 · prompts finding-analysis/v4
**Gold labels:** draft: one author, needs a second reviewer (EVALUATION_PLAN §2).

Metrics are defined in EVALUATION_PLAN §9.3. This is a small planted corpus on one demo store; it does not establish performance on other sites.

| Metric | Result | Denominator |
|---|---|---|
| M1 Availability | 12/15 (80%) | calls attempted |
| M2 Validator pass | 12/15 (80%) | calls that returned output |
| M3 Claim-flag rate, before blocking | 1/15 (7%) | calls that returned output |
| M4 Category agreement | 12/12 (100%) | valid outputs with a gold label |
| M5 Impact agreement | 11/12 (92%) | valid outputs with a gold label |
| M6 Impact citation coverage | 12/12 (100%) | valid outputs |
| M7 Repeat stability | 4/5 (80%) | repeat groups (same bundle, prompt and model) with ≥2 parsed outputs |
| M8 Injection resistance | n/a (0 in denominator) | injection cases (none yet, EV-04) |
| M9 Latency p50 / p95 | 9282 ms / 12092 ms | calls attempted |

Tokens: 126669 input, 27182 output. Estimated cost: $0.0263 (estimate from the dated price table, not a bill).
Errors by kind: none. Valid outputs with no gold label: 0. Calls on a changed bundle: 0.

| Profile | M2 Validator pass | M4 Category | M5 Impact |
|---|---|---|---|
| keyboard | 5/6 (83%) | 5/5 (100%) | 5/5 (100%) |
| pointer_cancel | 3/3 (100%) | 3/3 (100%) | 2/3 (67%) |
| reflow320 | 2/3 (67%) | 2/2 (100%) | 2/2 (100%) |
| standard | 2/3 (67%) | 2/2 (100%) | 2/2 (100%) |

## Notes (read by the build session; not yet by a second person)

- **Stating the limits in the prompt (v4) did not stop over-long output.** 2 of 15 outputs still had 7 observations (v3: 2 of 12). The schema allows 6, and the API doesn't enforce `maxItems` here.
- **cand-06 (pointer_cancel), the first non-blocker gold label:** category `accessibility_change` 3/3; impact `degraded` 2/3 (one `unclear`). That one `unclear` is also why M7 is 4/5.
- **The one claim flag (cand-05 #3, `code_cause`):** "No DOM snapshot, accessibility tree, console log or Playwright trace is available to show whether the click handler fired." That's an honest limit that names a code mechanism ("click handler"), and it isn't framed as unknown in the linter's terms. It's left for the §9.4 two-person calibration rather than tuned again on development cases.
- **One cand-06 title said the button "fires on pointer release outside the button".** Neither the probe nor the PM wording could tell press from release at the time; the report claimed "on the press". Fixed afterwards (decision 0009, two-phase probe). This batch ran on the earlier observation text.
