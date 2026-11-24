# ReleaseLens

ReleaseLens runs the same user task on two versions of a web app, a baseline and a candidate, under different interaction conditions (standard pointer, keyboard only, native 400% zoom, 320px reflow). It then shows a developer what actually happened, the screenshots and browser evidence behind it, and an AI explanation they can confirm, challenge, or dismiss.

The question it answers: did this change make an important task harder or impossible under the conditions we tested, and what's the evidence?

Human-AI Interaction course project. Five people, eight weeks.

## Status

**Phase 0 prototype is on `main`.** One checkout flow runs in real Chromium against a baseline and candidate build of a local demo store, with real screenshots, deterministic comparison, an explanation with visible provenance (live Claude Haiku when configured), and a review that survives refresh and API restart. Native 400% zoom is measured but **not integrated**; the narrow-screen demo uses a clearly labelled 320px reflow emulation.

**In review (branch `pm-platform`, 2026-11-24):** test cases a PM can write without code, a keyboard-only profile, and a plain-English results view. See below and the top entry of `docs/BUILD_STATUS.md`.

## For product managers

1. **Test cases** → copy a built-in or start a new one. Steps are plain: *Go to page*, *Click the button named…*, *Type a test value into the field labelled…*, *Check that … is visible*. Mistakes are explained next to the field. Every save is a new version; old runs keep the version they ran.
2. **Run against old vs new** → pick the conditions: standard pointer, keyboard only, or 320px reflow.
3. **Read the report** → a count of passed and failed checks, a grid of every step under every condition, and a card for each failure. The card says what happened in plain words and what it means for users, shows old vs new screenshots, and keeps the raw error under "For engineers".
4. **Record your release decision** → is it a real problem, and what should happen next. ReleaseLens reports what the test saw; it never tells you a release is safe.
5. **Runs** lists every past run with its counts.

Screenshots: `docs/status/pm-test-case-editor.png`, `pm-report-cand04-keyboard.png`, `pm-runs-history.png`.

Details, evidence and open items: [`docs/BUILD_STATUS.md`](docs/BUILD_STATUS.md). Demo walkthrough: [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md).

## Read these first

| File | What it is |
|---|---|
| [`CLAUDE.md`](CLAUDE.md) | Implementation and integrity rules for anyone (or any Claude session) writing code here |
| [`docs/PROTOTYPE_OCT22.md`](docs/PROTOTYPE_OCT22.md) | Phase 0: what to build and demo in 48 hours, owner assignments, gates, smoke checklist, 3-minute script |
| [`docs/BUILD_PLAN.md`](docs/BUILD_PLAN.md) | Full product scope, architecture, contracts, profiles, AI, GitHub, security, eight-week roadmap |
| [`docs/BACKLOG.md`](docs/BACKLOG.md) | Ordered task IDs per phase with acceptance checks |
| [`docs/EVALUATION_PLAN.md`](docs/EVALUATION_PLAN.md) | 24-scenario benchmark, dev/held-out split, developer pilot design |
| [`docs/SOURCE_NOTES.md`](docs/SOURCE_NOTES.md) | How the plan traces back to the chosen proposal |
| [`docs/START_HERE_PROMPT.md`](docs/START_HERE_PROMPT.md) | Copy/paste prompts: initial build, resume, milestone review |
| [`docs/HANDOFF_README.md`](docs/HANDOFF_README.md) | The original README of the planning package |

## Owners

Roles from the plan. Put real names in at kickoff.

| Role | Owns |
|---|---|
| A: Product/UI | Comparison form, report, evidence viewer, review controls |
| B: Runner/fixtures | Demo store variants, checkout DSL, Playwright replay |
| C: Accessibility/evidence | Native zoom spike, reflow profile, evidence capture |
| D: AI/evaluation | Model adapter, prompt, grounding validator, eval design |
| E: API/integration | Workspace, local repositories, job dispatch, startup scripts |

## Commands

Requires Node ≥22 (developed on 25.8.2) and pnpm (`npm install -g pnpm`).

```bash
pnpm install
pnpm e2e:install       # once: Playwright's bundled Chromium
pnpm dev:prototype     # web :3000, API :3001, baseline store :4100, candidate store :4101 (loopback only)
pnpm demo:reset        # clear fixture sessions; add --delete-runs to remove local run data
pnpm demo:stop         # free the four ports if a previous dev:prototype was killed
pnpm test:prototype    # all unit/integration tests, then real-stack UI end-to-end tests
pnpm typecheck
```

Optional live AI explanation: copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`, `AI_MODEL` (team uses `claude-haiku-5-5`) and `AI_BUDGET_USD`. Without a key the report shows a labelled deterministic evidence summary. Tests never call the live model.

### Testing your own app (Tavishi's `custom-targets`, included in `pm-platform`)

On the home page choose **Your app**, enter the baseline and candidate origins (for example `http://localhost:5000` and `http://localhost:5001`), and paste a flow in the same JSON format as `fixtures/flows/checkout-v1.json`. Details and limits: `docs/decisions/0004-custom-targets.md`.

- `localhost` is always allowed. Public hosts must be listed when starting the app: `RL_ALLOWED_TARGET_HOSTS=example.com,api.example.com pnpm dev:prototype`. Only test apps you own or are permitted to automate.
- If the page loads from another origin (an API host, a CDN), add it under "Other origins". Anything not allowed is blocked and listed in the report.
- Values typed by the flow (`"valueRef": "fixture.email"`) are read from `fixtures/data/<fixtureRef>.local.json`, which git ignores. Use a test account, never real customer data.
- The app's own data is not reset between runs.

Worked example (public practice site with a deliberately buggy version):

```bash
RL_ALLOWED_TARGET_HOSTS=practicesoftwaretesting.com,with-bugs.practicesoftwaretesting.com,api.practicesoftwaretesting.com,api-with-bugs.practicesoftwaretesting.com,cdnjs.cloudflare.com pnpm dev:prototype
```

Baseline `https://practicesoftwaretesting.com`, also allow `https://api.practicesoftwaretesting.com`; candidate `https://with-bugs.practicesoftwaretesting.com`, also allow `https://api-with-bugs.practicesoftwaretesting.com` and `https://cdnjs.cloudflare.com`; flow `fixtures/flows/testsmith-add-to-cart-v1.json`. Expected: observed regression at step `added` (no "Product added to shopping cart" confirmation on the buggy version). Live site data changes: if the baseline's product is out of stock, pick another product.

Other scripts: `pnpm analysis:smoke <runId>` (one live model call on a saved run), `pnpm spike:zoom` (native zoom measurement), `pnpm demo:capture` (drives the UI and saves report screenshots to `docs/status/`; makes live model calls if `.env` is configured), `pnpm demo:save-run <runId>` (save a finished real run as a recorded backup), `pnpm demo:capture-pm` (screenshots of the test case editor, a keyboard-defect report and runs history; start the prototype with `RL_DISABLE_DOTENV=1 RL_DATA_DIR=.capture-data` first so no model budget is spent).
