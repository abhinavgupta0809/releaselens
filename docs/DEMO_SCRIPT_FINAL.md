# Final demo script (shop, clinic, event)

About six minutes. Everything is a real run unless it says replay or saved.

## Before you present

```bash
cd releaselens-demo            # the feat/demo-scenarios branch
pnpm install && pnpm e2e:install
cp ../releaselens/.env .env    # only for live AI text; git ignores it
pnpm dev:prototype             # wait for "ReleaseLens prototype is ready"
```

Open http://127.0.0.1:3000. **Run Shop A, Shop B and Shop C once beforehand** (about 40–50 seconds each with all four checks) and keep the reports open in tabs. A live AI answer can be withheld by our checker (6 of 45 Haiku answers were on 29 Nov); if that happens, show it as step 4. To make a live run faster, untick "Finger or mouse slips off".

## Script

1. **The question (30 s).** Start page. "AI can tell you what changed in the HTML, CSS and API. These two redesigns differ by one line of CSS. One locks people out." Point at the two screens.
2. **Try both versions (60 s).** Walk through the shop example. Buy a bag on *Live today*, then on *Next release A*. Switch to **Phone size** and do it again: no Place order button. Scroll to old flow / new flow.
3. **Code difference (30 s).** Four releases, by lines changed. "Guess which one stops someone." Open the actual changes if asked.
4. **Test it like people (60 s).** Four people; **Run the test**; watch who is trying what. (Run it beforehand too; about 40 to 50 seconds.)
5. **Result (60 s).** "People on a small screen can't buy a bag." Code difference beside regression test. Replay.
6. **The AI and you (45 s).** Browser facts beside the AI explanation with its source; then save a decision and reload.
7. **What you can't see (30 s).** Release B: the two screens look the same, Tab never reaches the button. Optional: Event B for shaky hands.
8. **No crying wolf (15 s).** Release C: full redesign, nothing flagged.
9. **How well it works (90 s).** 36 of 36 caught, 0 of 108 false alarms; screenshots flag all 3 harmless redesigns; right every time: Haiku 4 of 9, Opus 3 of 9. Then: our own checker was too strict. We fixed its "e.g." bug, left the scores as measured, and show the rescored number beside them (Opus 6 of 9).

## Say plainly

- Minimum goal: 400% zoom works only in a side experiment; the app uses small-screen checks and calls them that.
- The pilot panel is empty until a pilot is run.
- One person wrote the labels. GPT models were not run. The judge has no human labels yet.

## Don't claim

Release safety, accessibility conformance, screen-reader or tremor-user usability, or that one model is better than another.
