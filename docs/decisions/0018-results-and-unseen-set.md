# 0018: Results you can check, the eval set in the app, and an unseen set

1 December 2026. The owner asked for more detail on the results page, where the eval set is, and how to trust its accuracy.

## What changed on screen

- **Results:** "Can you trust this result?" (what ran, earlier runs, the answer key behind a button so it doesn't sway a decision, the unseen result, the AI's part), the browser's measurements side by side, every step, and changed code lines that name the control. Those lines are found by name matching with no AI and labelled a place to look, not a cause.
- **`/evals/set`:** every unseen release, every release we built, and the ten AI cases with screenshots, our answer and all answers. File fingerprints are listed, and `pnpm eval:verify` checks them and recounts the numbers by a second route.
- **Counting:** numbers are now per check, not per repeat: 24 of 24 and 0 of 74 (72 of 72 and 0 of 222 counted each check three times).

## The unseen set

Our 98 checks are on apps and problems we made, and some checks were built for the release they catch, so they can't show accuracy on anything new.

- **Author:** an AI agent given only the live pages' source and `eval/unseen/BRIEF.md`. It wrote 30 releases (18 broken in some way, 12 not) and labels for 7 checks each.
- **Second labeller:** another agent that couldn't see the first labels. It agreed on 210 of 210. Its six tool calls were audited and stayed in its own folder. Both are the same model, so this is weak evidence.
- **Not perfectly blind:** agent sessions here are shown the project's CLAUDE.md, a memory index and commit titles. The author says it didn't use them.
- **Locked before any run:** releases and first labels in `0ecf868`, second labels in `fe3e47c`. Nothing in the runner, the apps or the labels changed afterwards. The harness was tried only on throwaway samples.
- **Run:** through the "Your own app" path, 3 times each, no AI. All repeats agreed.

## Result

| | Caught | Missed | No clear answer | Total |
|---|---|---|---|---|
| Broken checks | 22 | 18 | 15 | 55 |

| | Quiet | False alarm | No clear answer | Total |
|---|---|---|---|---|
| Fine checks | 80 | 21 | 54 | 155 |

Per release: a problem was found in 9 of 18 broken releases; 4 of 12 harmless ones were quiet throughout. 22 of 55 has an exact 95% interval of about 27–54%; checks in one release rise and fall together, so the real range is wider.

Reasons, written after scoring (`eval/results/2026-12-01-unseen/notes.json`; probes in `eval/scripts/unseen-probe.ts`):

- **8 missed (u08, u10, u22): a flaw in our runner.** The control is cut off where a person can't scroll. Playwright's own scroll-into-view moves it into sight anyway, so the test pressed something nobody could see. Confirmed with the mouse wheel. This breaks our own rule against hiding a failure and is not fixed yet.
- **7 missed (u29):** the test case checks that a booking was confirmed, not which time.
- **3 missed (u12, u19, u20):** both labellers expected two presses to send twice; a real double-click here sent one request. The labels may be wrong. Left as they are.
- **21 false alarms (u01, u05, u15, u17):** an extra step a person would work out (tick box, message, cookie notice) stops fixed steps and is reported as a problem.
- **69 unclear:** mostly renamed or rebuilt controls the fixed steps can't find, reported as "needs a look".

No label, score or runner code was changed after seeing this. Once any of these is fixed, this set is no longer unseen and a new one is needed.

## Limits

Three small apps of ours, AI-written releases, AI labels, no person has checked them. Not a rate for real websites.
