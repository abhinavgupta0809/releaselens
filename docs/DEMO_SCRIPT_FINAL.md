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

1. **The question (20 s).** Start page. "We redesigned our shop. It looks better. Can everyone still buy?" Pick *Shop: Next release A*, **Run comparison**.
2. **What broke (60 s).** Report for Shop A: read the headline, point at the red tile, then the two screens: the old one has Place order, the new one doesn't. Press **Start over** and **Play**.
3. **What you can't see (60 s).** Shop B: the two screens look the same. The Tab trail shows "never reached the control".
4. **The AI, and its limits (60 s).** "What the browser saw" is fact. The AI explanation says where it came from and links to evidence. If it was withheld, say why: our checker decides what a user may see, and it can be too strict.
5. **You decide (30 s).** Save *Confirmed regression* + *Fix before release*, reload, it's still there.
6. **No crying wolf (20 s).** Shop C: a full redesign, nothing flagged.
7. **Shaky hands (30 s, optional).** Event B: press by mistake, slide off, let go. Live today: nothing happened. Next release: it went through. "This is a browser check, not a study with people who have tremors."
8. **Evals (90 s).** Evals tab. Grid: 36 of 36 caught, 0 of 108 false alarms. Screenshots: 5 of 9, and all 3 harmless redesigns flagged. Models: right at least once 100%, right every time 44% (Haiku) and 33% (Opus). Click a hollow dot. Then the surprise: Opus lost because of *our checker*, so we left the score alone and reported the other number as after-the-fact.

## Say plainly

- Minimum goal: 400% zoom works only in a side experiment; the app uses small-screen checks and calls them that.
- The pilot panel is empty until a pilot is run.
- One person wrote the labels. GPT models were not run. The judge has no human labels yet.

## Don't claim

Release safety, accessibility conformance, screen-reader or tremor-user usability, or that one model is better than another.
