# Final demo script (shop, clinic, event)

About six minutes. Everything is a real run unless it says replay or saved.

## Before you present

```bash
cd releaselens-demo            # the feat/demo-scenarios branch
pnpm install && pnpm e2e:install
cp ../releaselens/.env .env    # only for live AI text; git ignores it
pnpm dev:prototype             # wait for "ReleaseLens prototype is ready"
```

Open http://127.0.0.1:3000. **Run Shop A, Shop B and Shop C once beforehand** (about a minute each with all seven checks) and keep the reports open in tabs. A live AI answer can be withheld by our checker (8 of 50 Haiku answers were on 1 Dec); if that happens, show it as step 4. To make a live run faster, untick "Finger or mouse slips off".

**Before each run-through: Reset demo** (top right). It empties the apps and moves old results to `data/archive`. Then run the releases above again, or untick "past results" to keep them.

## Script

1. **The question (30 s).** Start page. "AI can tell you what changed in the HTML, CSS and API. These two redesigns differ by one line of CSS. One locks people out." The three phones are clickable: place the order on *Live today*, look for the button on *Next release A*, place it on *Next release C*.
2. **Try both versions (45 s).** Shop, Next release A. Buy the bag on *Live today*, then on *Next release A*. Switch to **Phone** and try again. Nothing on this screen says what changed.
3. **Code difference (30 s).** Four releases, by lines changed. "Guess which one stops someone." Open the actual changes if asked.
4. **Test it like people (60 s).** Seven ways of using it; **Run the test**; watch the browser's real screens on both devices. (Run it beforehand too; up to two minutes.)
5. **Result (75 s).** "One new problem." Read the table: who could buy before, who can after. One card, not three: the same missing button for a phone, 300% and 400%. Select **Zoomed in to 400%**: that's the browser's own zoom. **Copy as a ticket**, paste it somewhere.
   Then **Next: see what changed** (45 s). "Every screen changed": point at the counts. Screen 4, **Phone**: number 1 is red, "Gone: Place order button". **Slide to compare**. Back to the result.
6. **The AI and you (45 s).** Open *How sure can you be?* (the browser tests, the AI explains, a checker reads the answer) and *How far to trust this* (12 of 12 caught, 0 of 24 false alarms for small screens, on apps we built). Then save a decision and reload.
7. **What you can't see (45 s).** Release D: every pixel matches, yet a slipped press places the order. **Release E**: choose only *Presses twice*; two quick presses place two orders, and the screenshot says so. **Clinic E**: fine on a laptop and a phone, covered when zoomed in.
8. **No crying wolf (15 s).** Release C: full redesign, nothing flagged.
9. **How well it works (90 s).** On our own releases 24 of 24 caught and 0 of 74 false alarms, as expected, since we built them; on 30 releases it had never seen, 22 of 55 caught, 18 missed, 15 unclear, 21 false alarms of 155. Say both; screenshots flag 9 of 11 broken and all 3 harmless redesigns; right every time: Haiku 4 of 10, Opus 7 of 10 (intervals overlap: don't name a winner). Where it's wrong: both call a double press "blocked". The judge has no human labels yet.

## Say plainly

- Minimum goal: 400% zoom now runs (and 300%), checked on every run, on our laptop. Clinic E is broken only under zoom.
- The pilot panel is empty until a pilot is run.
- One person wrote the labels. GPT models were not run. The judge has no human labels yet.

## Don't claim

Release safety, accessibility conformance, screen-reader or tremor-user usability, or that one model is better than another.
