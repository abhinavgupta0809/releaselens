# ReleaseLens


ReleaseLens is our attempt to catch that before it ships.

You give it the old and new version of a web app and a task, like checking out. It does the task on both versions in a real browser, under a few different ways people use the web: with a mouse, with the keyboard only, with a press that slides off the button, and on a narrow 320px screen. Then it shows you where things went differently, the old and new screenshots side by side, and an AI explanation of what that means for the person using the app. You make the final call.

**Demo video:** TODO: add the unlisted YouTube link.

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

- **400% zoom** was part of our minimum goal. The easy ways to fake it in Playwright (CSS zoom, a narrow window, a higher device scale) aren't what a low-vision person's browser actually does, and we didn't want to claim something we hadn't really tested. We got real browser zoom working in a side experiment , but it isn't wired into the app yet. So the app runs a **320px reflow** check and calls it exactly that. Ask for 400% and it says "not run", never "passed".
- **"Point to the cause in the code"** was a reach goal. The model doesn't see code changes yet, and in our first live runs it guessed a code cause anyway, twice. The validator caught both. Now the AI isn't allowed to name a code cause unless it has been shown the code.
- **Things we added that weren't in the plan:**
  - keyboard-only runs that really press Tab, Enter and Space, with no forced clicks;
  - a pointer slip-off check (WCAG 2.5.2);
  - a report section on what each version tells assistive technology;
  - a test-case editor, so PMs can write tests without code;
  - a mode for testing your own app from two URLs.


## The bugs we planted

To find out whether it actually works, we built a small demo store and seven "new versions" of it. Each has one change we made on purpose:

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

Everything below is on `main`.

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
- `pnpm test`: 287 passed, but three web test files couldn't start on Node 23.3 (see "Try it"). The team's last run, on Node 25.8.2, had 319 passing.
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
pnpm dev:prototype     # web :3000, API :3001, baseline store :4100, candidate store :4101 (loopback only)
pnpm demo:reset        # clear fixture sessions; add --delete-runs to remove local run data
pnpm demo:stop         # free the four ports if a previous dev:prototype was killed
pnpm test:prototype    # all unit/integration tests, then real-stack UI end-to-end tests
pnpm typecheck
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
- Keyboard-only results on public sites can be false alarms (see "Things that still bug us"). Check a keyboard failure by hand before acting on it.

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
| [TypeScript](https://www.typescriptlang.org), [tsx](https://tsx.is) | 7.0.2, 4.23.15 | Apache-2.0, MIT | Language and script runner |

### Services and data

- **Anthropic API, Claude Haiku 5.5 (`claude-haiku-5-5`):** live explanations of findings.
- **[Practice Software Testing](https://practicesoftwaretesting.com) by Testsmith:** a public practice store with a deliberately buggy version. We use it as an example target; none of its code is in this repo.
- **[WCAG 2.2](https://www.w3.org/TR/WCAG22/) (W3C):** the success criteria named in reports and decisions.
- All customer data in the demo store and fixtures is made up.

