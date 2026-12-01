# ReleaseLens

A small change to a web app can look fine and still stop someone from finishing what they came to do. ReleaseLens is our attempt to catch that before it ships.

You give it the old and new version of a web app and a task, like checking out. It does the task on both versions in a real browser, under a few different ways people use the web: with a mouse, with the keyboard only, zoomed in to 300% and 400%, pressing twice, with a press that slides off the button, and on a small screen. Then it shows you where things went differently, the old and new screenshots side by side, and an AI explanation of what that means for the person using the app. You make the final call.

**Demo video:** TODO: add the unlisted YouTube link.

**Prompts we used:** the model prompts are in [`prompts/`](prompts/), and the prompts we gave our coding assistant are in [`docs/prompt-disclosure.md`](docs/prompt-disclosure.md).

## Why we built this

A web app can pass its unit tests, its integration tests and even its visual regression tests, and still get harder to use after a change. The checkout page looks exactly right to someone with a mouse. Meanwhile, a keyboard user can't Tab to the last button. For someone zoomed in to 400%, the button has dropped out of the layout.

Visual regression tools like Applitools and SmartUI will tell you *something* changed, but in pixel and CSS terms. "Button moved 14px" doesn't tell you whether anyone is now stuck. They also mostly test with a mouse on a normal-size screen, so changes that only hit people with accessibility needs slip through.

We were thinking about small teams who ship often and don't have a QA person clicking through checkout before every release. They need a quick answer to three questions: did my change break something important, for whom, and do I need to fix it before it goes out?

So the idea was simple: run the task twice, compare, and have an AI say it the way a person would. "Keyboard users can no longer place an order", not "element changed from button to div".

## Why the human stays in charge

This is a human-AI interaction class, and this is the part we cared about most. The AI never gets the final word.

- **What the browser saw is the truth.** Pass or fail comes from actually doing the task. The AI explains the result; it can't change it.
- **Every explanation says where it came from:** live AI, a saved AI answer, a plain summary we generate without AI, or "AI unavailable". With no API key you get the plain summary, labelled as such, never made-up AI text.
- **The AI has to point at real evidence.** Every claim must cite a step or screenshot it was actually given. If it cites something that isn't there, or names a cause in the code it was never shown, the explanation is thrown out and the report says why.
- **You decide.** For each finding you say whether it's a confirmed regression, a false alarm, an acceptable change or needs investigation, and what happens next. Your decision is saved as its own revision, separate from what the AI said.
- **Mistakes don't cost the same.** A false alarm wastes someone's afternoon; a miss ships a broken checkout to real people. That's why the app shows its evidence instead of a confidence score, and never says a release is safe.

## What changed since our proposal

Here's what we said we'd do, and what we actually did.

- **400% zoom** was part of our minimum goal, and it now runs, at **300% and 400%**. It's the browser's own zoom: the easy ways to fake it in Playwright (CSS zoom, a narrow window, a higher device scale) aren't what a low-vision person's browser does. Every run proves the zoom took effect, or the check reports no result. Tested on our laptop only; a person hasn't repeated it by hand yet.
- **"Point to the cause in the code"** was a reach goal. The model doesn't see code changes yet, and in our first live runs it guessed a code cause anyway, twice. The validator caught both. Now the AI isn't allowed to name a code cause unless it has been shown the code.
- **Things we added that weren't in the plan:**
  - keyboard-only runs that really press Tab, Enter and Space, with no forced clicks;
  - a pointer slip-off check (WCAG 2.5.2);
  - a report section on what each version tells assistive technology;
  - a test-case editor, so PMs can write tests without code;
  - a mode for testing your own app from two URLs;
  - three demo apps (shop, clinic, event) with a before and after version, and a side-by-side replay of what the browser did;
  - an Evals page: what we caught, what comparing screenshots would have caught, and how often each AI model is right every time.


## The three demo apps

Each app has a *Live today* version and four or five *Next release* versions. The start page shows Shop A and C as a worked example; apart from that it doesn't say which are broken. In the app you go through five steps: try both versions (clickable, on a simulated phone or laptop), see the code difference, test it like people, see the result and decide, then see what changed (every difference numbered, and a slider).

| App | Next release A | B | C | D | E |
|---|---|---|---|---|---|
| Shop: buy a bag | Redesign; Place order gone on a small screen | Refresh; Tab can't reach Place order | Redesign, nothing broken | Looks identical; Place order fires on press | Redesign; two quick presses place two orders |
| Clinic: book a visit | Redesign; Confirm booking stays disabled | Refresh; Enter does nothing on a time slot | Redesign, nothing broken | Same look; Confirm booking gone on a small screen | Redesign; Confirm booking is covered at 300% and 400% zoom |
| Event: reserve a seat | Redesign; Reserve my seat gone on a small screen | Refresh; Reserve my seat fires on press | Redesign, nothing broken | Looks identical; Tab can't reach Reserve my seat | (none) |

## What the evaluation found (29 Nov to 1 Dec 2026)

All of it is on the **Evals** page and in [`eval/results/2026-12-01-detection-v2/summary.md`](eval/results/2026-12-01-detection-v2/summary.md).

- **Catching planted problems (no AI):** 24 of 24 broken checks caught and 0 of 74 false alarms, over 14 versions × 7 conditions, the same in all 3 repeats (1 Dec). We built these apps and problems.
- **On 30 releases it had never seen (no AI):** 22 of 55 broken checks caught, 18 missed, 15 unclear; 21 false alarms and 54 unclear of 155 fine checks (1 Dec, decision 0018). AI-written and AI-labelled, locked before running. Open every one under How well it works → Open the eval set.
- **Against a basic screenshot comparison:** it flagged 9 of 11 broken versions and all 3 harmless redesigns. ReleaseLens flagged 11 of 11 and 0 of 3. We chose which versions change visually, so this illustrates the difference; it isn't a real-world rate.
- **AI explanations, 10 cases × 5 tries (1 Dec):** Claude Haiku 5.5 was right at least once on 10 of 10 cases (pass@5) but right every time on 4 (pass^5). Claude Opus 5.5: 9 of 10, and 7. On 29 Nov, on the apps' earlier look and different cases: Haiku 9 of 9 and 4, Opus 9 of 9 and 3 (before we fixed a bug in our checker). Different cases, so not a trend.
- **Where the AI is wrong:** both models call a double press "blocked" when our label says "degraded" (Opus 0 of 5, Haiku 1 of 5). Our evidence records that step as blocked, which probably leads them there.
- **LLM judge:** Claude Sonnet 5.5 rejected all 9 deliberately bad answers, and called 37 of 50 Haiku and 34 of 50 Opus answers fully supported. Nobody has compared it with human labels yet, so we treat it as a hint.

Limits: one person wrote the labels, the apps and bugs are ours, ten cases can't rank close models, and GPT models were not run. Design and its changes: [`docs/decisions/0012-demo-scenarios-and-model-eval.md`](docs/decisions/0012-demo-scenarios-and-model-eval.md).

## The earlier test builds

To find out whether it actually works, we first built a small demo store and seven "new versions" of it. They are under **Earlier test builds** on the start page. Each has one change we made on purpose:

| Build | What we changed | Who it affects |
|---|---|---|
| cand-01 | Spacing and a decorative border, nothing else | Nobody. It checks that we don't cry wolf |
| cand-02 | Place order is disabled whenever the cart has something in it | Everyone |
| cand-03 | Place order disappears on narrow screens | People on small screens or zoomed way in |
| cand-04 | Place order can't be reached with Tab | Keyboard users |
| cand-05 | Place order can be focused, but Enter does nothing | Keyboard users |
| cand-06 | Place order fires on press, so sliding off doesn't cancel it | Anyone who presses by mistake |
| cand-07 | A header link loses its name, and order lines stop being a list; checkout still works | Possibly screen-reader users. We report the change as evidence; we don't test screen readers |

## Where it's at (28 Nov 2026)

This section describes `main`. The three demo apps, replay and Evals page are on the branch `feat/demo-scenarios`.

**What works, start to finish:**

1. Run `pnpm dev:prototype`.
2. Pick a demo build, or enter two URLs of your own app.
3. Playwright does the task in real Chromium on both versions, under each condition you chose.
4. You get a report with:
   - a grid of every step;
   - a plain-English card for each failure;
   - old and new screenshots;
   - an explanation that shows where it came from;
   - a section on what each version tells assistive technology.
5. Your review decision survives a refresh and an API restart.

People without engineering time can write test cases from plain steps.

**What we checked on 28 Nov (commit `e5fc55c`):**

- `pnpm typecheck`: clean.
- `pnpm test:e2e`: 12 of 12 passed.
- `pnpm test`: 287 passed, but three web test files couldn't start on Node 23.3 (see "To use"). The team's last run, on Node 25.8.2, had 319 passing.
- All 7 planted builds got the right result under every condition the answer key covers (15 of 15).

**The AI explanations (24 Nov):**

- We made 15 live calls to Claude Haiku 5.5 with prompt v4.
- 12 of the 15 answers passed the validator.
- Of those 12, the category matched our label every time (12 of 12), and the user impact matched 11 times.
- Take that with a grain of salt: one person wrote the labels, on a small set of bugs we planted ourselves.

Details: [`eval/results/2026-11-24-live-dev-v2-v4/summary.md`](eval/results/2026-11-24-live-dev-v2-v4/summary.md).


## To use

You'll need Node 24 (24.15 or newer) and pnpm (`npm install -g pnpm`). We develop on Node 25.8.2. On Node 23 the app runs, but three web test files can't start, because jsdom needs a newer Node.

```bash
pnpm install
pnpm e2e:install       # once: Playwright's bundled Chromium
pnpm dev:prototype     # web :3000, API :3001, stores :4100/:4101 (loopback only)
pnpm demo:reset        # or the Reset demo button: clear fixture sessions; add --delete-runs to remove local run data
pnpm demo:stop         # free the four ports if a previous dev:prototype was killed
pnpm test:prototype    # all unit/integration tests, then real-stack UI end-to-end tests
pnpm typecheck
pnpm eval:verify       # check file fingerprints and recount the published numbers (no model calls)
pnpm eval:publish      # rebuild the Evals page's numbers from saved results (no model calls)
```

Then open http://127.0.0.1:3000.

Want live AI explanations? Copy `.env.example` to `.env` and set:

- `ANTHROPIC_API_KEY`;
- `AI_MODEL` (we use `claude-haiku-5-5`);
- `AI_BUDGET_USD` (it refuses to run without a budget).

Without a key, the report shows a labelled summary built without AI. The tests never call the live model.

### Testing your own app

On the home page choose **Your app**. Enter the baseline and candidate origins (for example `http://localhost:5000` and `http://localhost:5001`), then paste a flow in the same JSON format as `fixtures/flows/checkout-v1.json`, or pick a saved test case. 

- `localhost` is always allowed. Public hosts have to be listed when you start the app: `RL_ALLOWED_TARGET_HOSTS=example.com,api.example.com pnpm dev:prototype`. Only test apps you own or have permission to automate.
- If the page loads things from another origin (an API host, a CDN), add it under "Other origins". Anything not allowed is blocked and listed in the report.
- Values the flow types in (`"valueRef": "fixture.email"`) come from `fixtures/data/<fixtureRef>.local.json`, which git ignores. Use a test account, never real customer data.
- Your app's own data isn't reset between runs.
- Keyboard-only results on public sites can be false alarms. Check a keyboard failure by hand before acting on it.

Worked example, using a public practice site that has a deliberately buggy version:

```bash
RL_ALLOWED_TARGET_HOSTS=practicesoftwaretesting.com,with-bugs.practicesoftwaretesting.com,api.practicesoftwaretesting.com,api-with-bugs.practicesoftwaretesting.com,cdnjs.cloudflare.com pnpm dev:prototype
```

| Field | Value |
|---|---|
| Baseline | `https://practicesoftwaretesting.com` |
| Baseline, also allow | `https://api.practicesoftwaretesting.com` |
| Candidate | `https://with-bugs.practicesoftwaretesting.com` |
| Candidate, also allow | `https://api-with-bugs.practicesoftwaretesting.com` and `https://cdnjs.cloudflare.com` |
| Flow | `fixtures/flows/testsmith-add-to-cart-v1.json` |

You should see an observed regression at step `added`: the buggy version never shows "Product added to shopping cart". It's a live site, so its data changes. If the baseline's product is out of stock, pick another one.


## References 

### Libraries and tools

| Name | Version | License | What we used it for |
|---|---|---|---|
| [Playwright](https://playwright.dev) | 1.64.1 | Apache-2.0 | Driving Chromium for every run, and the end-to-end tests |
| [React](https://react.dev) | 19.3.1 | MIT | Web UI |
| [Vite](https://vite.dev) | 8.3.4 | MIT | Web dev server and build |
| [Fastify](https://fastify.dev) | 5.12.7 | MIT | API and demo store servers |
| [Zod](https://zod.dev) | 4.6.7 | MIT | Shared contracts and validation |
| [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) | 0.135.0 | MIT | Model calls for live explanations |
| [Vitest](https://vitest.dev), [Testing Library](https://testing-library.com), [jsdom](https://github.com/jsdom/jsdom) | 5.0.5, 16.3.3, 30.1.3 | MIT | Unit and component tests |
| [OpenAI SDK](https://github.com/openai/openai-node) | 7.65.0 | Apache-2.0 | Evals only: GPT models (not run yet) |
| [pixelmatch](https://github.com/mapbox/pixelmatch), [pngjs](https://github.com/pngjs/pngjs) | 8.0.0, 7.0.0 | ISC, MIT | Screenshot-comparison baseline in the evals |
| [Instrument Sans](https://github.com/Instrument/instrument-sans) via Fontsource | 5.3.0 | OFL-1.1 | The web UI's typeface |
| [TypeScript](https://www.typescriptlang.org), [tsx](https://tsx.is) | 7.0.2, 4.23.15 | Apache-2.0, MIT | Language and script runner |

### Services and data

- **Anthropic API, Claude Haiku 5.5 (`claude-haiku-5-5`):** live explanations of findings. Evals also used Claude Opus 5.5 (explanations) and Claude Sonnet 5.5 (judge).
- **[Practice Software Testing](https://practicesoftwaretesting.com) by Testsmith:** a public practice store with a deliberately buggy version. We use it as an example target; none of its code is in this repo.
- **[WCAG 2.2](https://www.w3.org/TR/WCAG22/) (W3C):** the success criteria named in reports and decisions.
- All customer data in the demo store and fixtures is made up.

