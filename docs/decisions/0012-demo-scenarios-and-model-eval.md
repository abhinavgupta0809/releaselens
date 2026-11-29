# 0012: Demo scenarios, replay, and model comparison (design)

Date: 2026-11-29 · Status: owner said to build it (2026-11-29), revised after a builder check · Branch: `feat/demo-scenarios` · Base: `main` at `200224f`

(0011 is left free: `docs/BUILD_STATUS.md` reserves it for the axe decision.)

## 1. Intent

For the course final (presentations 30 Nov–3 Dec, slides 4 Dec, report, zip and video 11 Dec) a viewer who knows nothing about accessibility testing should see a before and after version of a small app, see ReleaseLens find what stopped someone, and see evidence of how reliable that is.

**Owner's words, summarised:** evals play a strong part; whatever is shown must be visually understandable ("mouse testing" is not); a small before-launch/after-launch prototype with our project working on it; three before/after examples covering three scenarios; pass@k, pass^k or an LLM judge; compare two or three Claude models with cheap ChatGPT models.

**Goals:** three scenarios, each with an easy-to-see, a hidden and a harmless version; a slow side-by-side replay; an Evals page; a 4-model comparison on 9 frozen cases × 5 tries.

**Non-goals:** native 400% zoom, axe, recorded browser video, live step streaming, hosting, changing the app's own model (it stays Haiku).

**Anti-goals:** a staged animation presented as a run; numbers without a saved result; a claim of release safety, conformance, screen-reader or tremor-user usability; a model ranking that 9 cases can't support.

## 2. Approaches

| Choice | Options | Picked |
|---|---|---|
| Showing a run | A: replay the real step screenshots. B: record browser video (runner changes, slowed runs) | A, by the owner |
| Three apps | Path prefixes on the two existing store servers, or six new servers | Path prefixes (our call): no new ports or startup steps |
| Who is graded | Code checks decide pass/fail; the judge only rates claim support | Code checks first (owner approved) |

## 3. Scenarios and builds

One store process per side, as now. The shop keeps its current paths, so `checkout-v1` and its hash don't change. The clinic lives under `/clinic/`, the event under `/event/`. New flows: `booking-v1` and `signup-v1`, each ending in a visible success heading, with fixture values in `fixtures/data/`. `flowId` becomes an enum of the three; old manifests stay valid.

The shop's base CSS is restyled so the baseline looks like a real shop (inline SVG product art, no external assets). `cand-01`–`cand-07` keep their behaviour and inherit the new base style. Frozen sets `dev-v1`/`dev-v2` are never rewritten.

Easy and harmless builds carry a visible "new look". Hidden and extra builds look the same as Live today, so a viewer can't find the problem by eye and a screenshot comparison isn't handed the answer. Each build has at most one planted problem. Build IDs stay opaque to the runner, API and model.

`cand-01`–`cand-07`, `reflow320` and `zoom400` stay selectable under "Advanced" (existing E2E tests, capture scripts and the cand-07 tree-diff demo need them).

| Build | App | Role | Planted change | Fails under |
|---|---|---|---|---|
| cand-08 | Shop | Easy | Place order hidden at ≤480px | small_screen |
| cand-09 | Shop | Hidden | Place order has no tab stop | keyboard |
| cand-10 | Shop | Harmless | Full redesign | none |
| cand-11 | Shop | Extra | Place order acts on press | pointer_cancel |
| cand-12 | Clinic | Easy | Confirm stays disabled | standard (and all others) |
| cand-13 | Clinic | Hidden | A time slot takes focus, Enter does nothing | keyboard |
| cand-14 | Clinic | Harmless | New colours | none |
| cand-15 | Clinic | Extra | Confirm hidden at ≤480px | small_screen |
| cand-16 | Event | Easy | Submit hidden at ≤480px | small_screen |
| cand-17 | Event | Hidden | Submit acts on press | pointer_cancel |
| cand-18 | Event | Harmless | New layout | none |
| cand-19 | Event | Extra | Submit has no tab stop | keyboard |

The 9 AI cases are every build above except the three harmless ones, each under the one profile in the last column (cand-12: standard). Ground truth goes in `eval/ground-truth/p1-scenarios.json`, read only by scorers. Impact labels: `blocked` for all except cand-11 and cand-17 (`degraded`, category `accessibility_change`), matching cand-06's existing label. A second teammate labels independently before the paid run. Disagreements are resolved by discussion before any paid call and both original labels are kept. If no second labeller is available, the run goes ahead with one-author labels, marked draft wherever a number appears.

**UI names:** "Live today" and "Next release A/B/C/D" per app. No UI text names the defect.

## 4. Small-screen profile

`reflow320` stays (320×240). Finding: in `dev-v2/cand-03-reflow320-submit` the baseline and candidate screenshots before `submit` have the same sha256, because the missing button is below a 240px-tall viewport. So its evidence can't be seen.

Add `small_screen`: 390×844, `verification: emulated_reflow`, label "Small screen · 390×844 viewport · 100% zoom (not a real phone, not browser zoom)". The baseline's final button must be fully visible in the viewport before `submit`; a test asserts it.

## 5. Frontend

**Words people understand** (full technical label stays under "For engineers"):

| Profile | Shown as |
|---|---|
| standard | Clicking |
| small_screen | Small screen |
| keyboard | No mouse (Tab and Enter) |
| pointer_cancel | Finger or mouse slips off |
| reflow320 | Very narrow screen (320px) |

**Start:** three app cards with thumbnails, a version picker, and the first four profiles preselected. "Your app" moves behind "Advanced".

**Report, top to bottom:**
1. Plain headline ("People on a small screen can't place an order on the next release").
2. **Replay:** Live today and Next release side by side, large. One step every 1.5 s, both sides on the same step ID, stopping at the first step where they differ. Play, pause, step, and a progress dot per step. Frames are the stored screenshots in order (`before`, then `after` or `failure`). Labelled "Replay of real screenshots; slowed down". It never plays by itself when reduced motion is requested.
3. Keyboard runs show the recorded Tab stops as a chip trail under the replay. Where the failed step recorded a `boundingBox`, the control is outlined on the candidate frame; with no box (a hidden control) a caption says it wasn't visible. Passed steps record no box, so nothing is drawn on the baseline.
   Slip-off runs: the stored `failure` screenshot of the candidate equals the baseline's success page, because the order went through. So the replay adds a probe frame on both sides: the `before` screenshot with the recorded `pressedAt`→`releasedAt` path drawn on it, then the recorded effect in words ("Let go outside the button: nothing happened" / "…: the form was submitted anyway"). Drawn marks are labelled as drawn from the record, not part of the screenshot.
4. "What the browser saw" beside "AI explanation" (provenance label unchanged), then "Your decision".
5. Who is affected: one tile per profile.
6. All steps, run details, engineers' view, collapsed.

**Target size** (2.5.8) is shown in plain words when a control is under 24px. Today it is raw JSON in the engineers' view.

**Evals page (`/evals`):** four panels.
1. *Did it catch the planted problems?* Build × profile grid.
2. *Is it better than comparing screenshots?* ReleaseLens vs pixel comparison, same grid.
3. *Can you trust the AI?* One dot per try, per model; a withheld dot opens the reason. pass^5 is the headline, pass@5 beside it. Judge results sit below with their validation status.
4. *Does it help people?* Empty ("Pilot not run yet") until real data exists.

It reads one generated file, `eval/published/summary.json`, which carries the source result folder, date and commit for each number. The API, runner and model never read it. Each panel prints its limits. Pilot participants must not be shown this page.

## 6. Evaluation

**Detection grid.** 12 new builds × 4 profiles = 48 cells × 3 repeats, no AI. Saved to `eval/results/`. Reports true/false positives and negatives, plus cells that disagreed between repeats. The README's "15 of 15" has no saved result file that we found, so it is rerun and saved too.

**Pixel baseline.** Compare baseline and candidate screenshots on steps both sides passed plus the failed step's `before` frame, under `standard` and `small_screen` only (what a screenshot tool would normally capture). Flag a build when more than 0.1% of pixels differ in any frame; report 0% and 1% as well. The threshold is fixed before looking at results. It is a basic comparison, not any commercial tool. Scoring unit: the build (does it contain a problem, and was it flagged?). Under the design above it should flag redesigns whether or not they are broken, and can't see problems with no visual change. Which builds change visually was our choice, so the page says this illustrates the difference and doesn't estimate real-world rates.

**AI answers.** Freeze the 9 cases as `eval/cases/demo-v1`. Models: `claude-haiku-5-5`, `claude-opus-5-5`, `gpt-6-luna`, `gpt-6.1-terra`; same prompt (`finding-analysis/v4`), evidence, images and schema; effort `medium` set explicitly; 5 independent tries: 45 calls per model, 180 in total.

A try **passes** when the product validator accepts it, and category and impact match the label, and user impact cites at least one evidence ID. For n = 5 tries with c passes:
- pass@k = 1 − C(n−c, k) / C(n, k)
- pass^k = C(c, k) / C(n, k)

averaged over cases, for k = 1, 3, 5, with every case shown and a bootstrap interval over cases. Two secondary numbers, fixed in advance and reported beside the main one: (a) for cand-11 and cand-17, also accepting `blocked`, because the runner records that outcome as blocked and the prompt defines no impact terms; (b) ignoring only the observations-too-long rule, because providers may enforce array limits differently at the API. The schema sent to each provider is saved. `demo-v1` is a development set: its bug classes were known while the prompt and linter were tuned, so nothing here is a held-out result. The prompt, linter and labels don't change after the first paid call; if they must, it's a new version and the whole set reruns.

A refusal or truncated answer is a failed try. Timeouts, 429s, 5xx and auth errors are infrastructure: retried at most twice, recorded separately, never scored; a case with fewer than 5 scored tries is marked incomplete.

**Judge.** `claude-sonnet-5-5`, not a contestant. It sees the evidence and one answer with the model name removed, and marks each claim supported, contradicted or not verifiable (structured output; answer text is untrusted). Code splits the claims from the answer's own fields: title, summary, each observation, the user-impact statement. An answer fails the judge if any claim is contradicted or its title or impact is not supported. It judges accepted and rejected answers, and never decides pass/fail. Checks: an empty answer, "I don't know", and a confident answer to another case must all fail; two teammates label 25 answers independently and agreement is reported. If a control passes, or agreement with the human labels is under 80%, or no human labels exist, judge numbers appear only as "not validated" and never in a headline. Because two contestants are Claude models, possible family bias is stated next to the result.

**What this can't show:** 9 cases on three apps we built can expose large gaps, not rank close models. Repeats aren't independent cases.

## 7. Providers, money, keys

- New `OpenAIProvider` behind the existing `AnalysisProvider`, official SDK, pinned. Evals only.
- No server-side model fallbacks; every call asserts the served model is the one requested.
- `price table` gains the new models with dates and sources. Eval spend has its own ledgers and caps: **$15 Anthropic, $5 OpenAI** (owner approved 2026-11-29). Estimate: $8.60 at Haiku's average tokens; Opus may use more. The app keeps Haiku and its own $10 budget.
- This replaces decision 0003's Haiku-only rule **for evals only**.
- Eval timeout 180 s for every model (product stays at 45–60 s); report tries over 60 s.
- `OPENAI_API_KEY` is added to `.env` by the owner. Without it the OpenAI rows are marked "not run" and the rest proceeds.
- Order: 1 call per model, then 1 case × 5, then the full set. Stop if measured cost projects past a cap.

## 8. Hand tremor

Present on `main`: the slip-off profile (press, slide 40px off, release, before each click), keyboard operation, and target-size measurement. In this design slip-off is one of the four default profiles and is the Event app's hidden problem. Not covered: a wobbling pointer during a press, accidental double presses, long holds and drags. None of it is a study with people who have tremors, and the UI keeps saying so. A double-press check is a possible later addition, outside this design.

## 9. Stages

| Stage | Contents | Gate |
|---|---|---|
| 0 (people) | One 20-minute formative pilot (EV-06, the course requirement) on the old app, still available on `main`. Not the §7 comparative study; panel 4 may show quotes and changes, no rates. Does not block the build | Notes saved, with consent |
| 1 | Shop restyle, cand-08–11, small_screen, replay, report order, Evals page with existing Haiku data | Shop demo runs end to end on a clean start |
| 2 | Clinic and event apps, flows, cand-12–19, detection grid, pixel baseline | Every cell matches ground truth, or the miss is reported |
| 3 | Providers, demo-v1 freeze, second labels, paid runs, judge, published summary | Every number on `/evals` traces to a saved result |
| 4 | README (missing opening line, dead section references, prompts link, demo video link), `BUILD_PLAN.md` references, demo script, prompt disclosure | Another machine follows the README |

Cut order if time runs out: OpenAI rows, then the judge, then the extra builds (cand-11, 15, 19), then the event app. The shop, replay and Evals page are never cut.

If the slot is before Stage 1 is stable, the demo uses the current app and the 24 Nov Haiku result (5 cases × 3: accepted on every try 2/5, accepted at least once 5/5; with category and impact matching, 1/5 and 5/5), labelled with its date and denominators.

## 10. Testing

Contract tests for old manifests; store tests for every build; runner tests for `small_screen`; unit tests for pass@k/pass^k against hand-worked values, pixel thresholds, and replay frame order and stop point; a test that no defect label or ground truth reaches the model payload; OpenAI provider against a stand-in; E2E for start → run → replay → decision → refresh. No test calls a paid model.

## 11. Left to the builder

Visual styling, exact copy, component names, SVG art, dependency versions (pinned, verified), and the summary.json shape.

## 12. Added after reading the results (2026-11-29)

Opus scored below Haiku on the primary rule, which usually means a grader problem, so every failed try was read. All 12 withheld Opus answers were rejected by one checker rule, `code_cause in uncertainties`: they name possible causes ("e.g. display:none") while saying the cause is not known. Three of Haiku's rejections are the same. This is one reader's view (Claude Code), not yet a second person's.

The checker, prompt, labels and primary rule were not changed. `post_hoc_uncertainty` reports what pass^k would be if that single rule were off. It was chosen after seeing the outputs, so it is always labelled after the fact and is not a score. Whether to relax the rule is a product decision for its own change, checked on new cases.

Follow-up, tested the same day on the saved answers: of the 15 answers withheld by that rule alone, 3 (all Opus) are a bug. `sentences()` in `claim-lint.ts` splits after "e.g.", so the code term lands in a fragment without the word "unknown" that decision 0008 allows. Joining "e.g." to the next word removes exactly those 3 flags. The other 12 use phrasings outside `UNKNOWN_FRAME` ("unconfirmed which event", "no data is available to show which", "is unknown. A changed tabindex … possible" across two sentences). Not fixed here: changing the checker after the first paid call would change what the scores mean.

Two more anomalies checked the same day. (1) The pixel comparison's flag on cand-11 (no visual change) comes from the simulated order number on the confirmation page (largest difference at `submit/after` and `success`), so 4 of its 5 hits are on a real visual change. (2) All 11 claims the judge called contradicted are in the two slip-off cases. The evidence given to both writer and judge says the slide-off had no effect and shows a success page, and never says a normal click followed the cancelled press, so a careful reader can take the baseline as inconsistent. Fixing that observation text is a product change for later; the judge numbers stay unvalidated.

The "e.g." bug was fixed on 2026-11-29 (owner asked for it) with the withheld sentences as tests. The published scores are the ones measured before the fix and say so; `rescored` applies the fixed checker to the same saved answers, with no model calls. The narrow list of "unknown" phrasings is unchanged.
