# Evaluation summary (generated 2026-12-01T09:10:24.888Z, commit b42196c)

**Checker:** Scores were measured on 2026-11-29 before a bug in our checker was fixed (it ended sentences at “e.g.”). The app now uses the fixed checker. The "rescored" column applies the fixed checker to the same saved answers.

Labels: draft: one author, needs a second reviewer (EVALUATION_PLAN §2). Development set on apps we built; not a held-out result.

Detection: 72/72 build×condition cells correct in every repeat; found 60/60, false alarms 0/156, unstable cells 0.
Earlier builds (p0 key): 15/15.

Pixel comparison (>0.1%): flagged 7/9 broken and 3/3 harmless builds.

| Model | Cases | pass rate | pass@5 | pass^5 | pass^5 (lenient impact) | pass^5 (ignore length) | pass^5 (POST HOC: uncertainty rule off) | withheld | of those, uncertainty rule only | RESCORED with fixed checker: pass^5 / withheld | $/call | p50 ms | infra errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| claude-haiku-5-5 | 9 | 76% | 100% | 44% (11%–78%) | 56% | 44% | 67% | 6 | 3 | 44% / 6 | 0.00162 | 8948 | 0 |
| claude-opus-5-5 | 9 | 73% | 100% | 33% (0%–67%) | 33% | 33% | 89% | 12 | 12 | 67% / 9 | 0.05359 | 9447 | 0 |
| gpt-6-luna | not run | | | | | | | | | | | | |
| gpt-6.1-terra | not run | | | | | | | | | | | | |

Judge (claude-sonnet-5-5): controls failed 9/9; human agreement none yet; NOT VALIDATED. claude-haiku-5-5: 35/45 answers supported, 3/372 claims contradicted; claude-opus-5-5: 30/45 answers supported, 8/370 claims contradicted.
Haiku 24 Nov batch: pass@3 5/5, pass^3 1/5.
