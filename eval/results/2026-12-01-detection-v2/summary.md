# Evaluation summary (generated 2026-12-01T10:58:17.460Z, commit 7ca0f29)

Scored with the checker as it is now (after the "e.g." fix). The "rescored" column applies today's checker to the saved answers.

Labels: draft: one author, needs a second reviewer (EVALUATION_PLAN §2). Development set on apps we built; not a held-out result.

Detection: 98/98 build×condition cells correct in every repeat; found 72/72, false alarms 0/222, unstable cells 0.
Earlier builds (p0 key): 15/15.

Pixel comparison (>0.1%): flagged 9/11 broken and 3/3 harmless builds.

| Model | Cases | pass rate | pass@5 | pass^5 | pass^5 (lenient impact) | pass^5 (ignore length) | pass^5 (POST HOC: uncertainty rule off) | withheld | of those, uncertainty rule only | RESCORED with fixed checker: pass^5 / withheld | $/call | p50 ms | infra errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude-haiku-5-5 | 10 | 66% | 100% | 40% (10%–70%) | 50% | 40% | 40% | 8 | 3 | 40% / 8 | 0.00197 | 10812 | 0 |
| claude-opus-5-5 | 10 | 82% | 90% | 70% (40%–100%) | 80% | 70% | 80% | 4 | 4 | 70% / 4 | 0.05811 | 9350 | 0 |
| gpt-6-luna | not run | | | | | | | | | | | | |
| gpt-6.1-terra | not run | | | | | | | | | | | | |

Judge (claude-sonnet-5-5): controls failed 9/9; human agreement none yet; NOT VALIDATED. claude-haiku-5-5: 37/50 answers supported, 8/431 claims contradicted; claude-opus-5-5: 34/50 answers supported, 3/414 claims contradicted.
Haiku 24 Nov batch: pass@3 5/5, pass^3 1/5.
