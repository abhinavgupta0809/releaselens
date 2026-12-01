# 0017: A zoom-only problem, a double press, Reset demo, and the AI evaluation rerun

Date: 2026-12-01 · Status: built on `feat/demo-scenarios` at the owner's request

## Two new releases

1. **Clinic E (`cand-20`)** has a header and a notice that stay put on the review page. On a laptop and a phone they leave room. At 300% and 400% they cover Confirm booking. Only the zoom checks find it. New failure reason `target_covered`, read from the browser's own account of what took the press.
2. **Shop E (`cand-21`)** sends the order in the background with nothing to stop a second press, and the shop makes two orders. The usual "Order confirmed" check passes. Every other version ignores a second press within three seconds; that guard was added to all of them.
3. **New check, double press:** the task's last press is made twice with real mouse input, and the check counts the requests the browser sends (anything but a page load). It can't see whether a server ignores the second one, and the report says so. It's a product check, not a WCAG criterion, and not a study with people whose hands shake. On your own app a second request may be real: use a test account.

## A freeze found by the evaluation

A detection run hung. Playwright's log showed one unanswered call: Chromium never replies to a screenshot request that a page change interrupts, and the zoomed capture had no time limit. Fixed with a limit and one retry; a test hangs without it. Shop E under zoom then ran 25 times without hanging. A first guess at a reproduction (a light test page, 150 tries) didn't hang, so nothing was changed until the real app reproduced it.

## Reset demo

`POST /api/v1/demo/reset` and a button in the header. It empties the demo apps and, when asked, moves past results and decisions to `data/archive/<time>` and puts the three recorded runs back. Nothing is deleted. Test cases, evaluation results and the AI spend record aren't touched. It is refused while a test runs.

## Evaluation, all rerun on this code

The key for the new builds and the new check was written before any of them ran.

- **Detection:** 14 releases × 7 checks × 3 repeats: 72 of 72 caught, 0 of 222 false alarms, 98 of 98 cells stable. Earlier builds 15 of 15.
- **Screenshot comparison:** flags 9 of 11 broken and 3 of 3 harmless. Most releases now look different, so it flags most of everything.
- **AI (10 cases × 5 tries, frozen as `demo-v2`), scored with the fixed checker:**

| | pass@5 | pass^5 | single tries | withheld | $ per answer |
|---|---|---|---|---|---|
| Haiku 5.5 | 10 of 10 | 4 of 10 | 33 of 50 | 8 | 0.0020 |
| Opus 5.5 | 9 of 10 | 7 of 10 | 41 of 50 | 4 | 0.0581 |

- **Both models call the double press "blocked".** The label says "degraded" (the person does get their order, twice). Opus was 0 of 5 there and Haiku 1 of 5. All ten answers count under the lenient-impact number, which was extended to this case before any paid call. Likely reason: our evidence records the step as blocked, as it does for a slip-off. The label was not changed after seeing this.
- **Judge (Sonnet 5.5):** rejected 9 of 9 bad answers; called 37 of 50 Haiku and 34 of 50 Opus answers fully supported; 8 of 12 withheld answers looked supported. Still no human labels, so still not validated.
- GPT models not run (no key). Ten cases can't rank close models: the pass^5 intervals overlap (10–70% and 40–100%). These cases differ from 29 November's, so the change isn't a trend.
- Cost $5.54 (estimated from usage), slightly over the $3–5 quoted; $10.01 of the $15 cap in total. Clinic D was left out of `demo-v2` to keep the cost down; it is the same missing button as Shop A.

## Step order

At the owner's request "See what changed" moved from first to last: try both, code difference, test, result, then what changed. It explains the result instead of giving it away, so the change summaries are also gone from the start page and from the release tabs before that step. This replaces step 1 in decision 0015.
