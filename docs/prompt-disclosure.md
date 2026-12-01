# Prompt disclosure

The course requires full disclosure of prompts used in the application, development, fixture generation and analysis. Secret values are never recorded here.

## Application prompts (sent to the model at runtime)

| Version | Files | Status |
|---|---|---|
| finding-analysis/v1 | `prompts/finding-analysis/v1/system.txt`, `user.txt` | Verbatim from BUILD_PLAN §10.4. Used for the first three live calls on 2026-10-20. |
| finding-analysis/v2 | `prompts/finding-analysis/v2/system.txt`, `user.txt` | v1 plus one line: "If CODE CONTEXT is none, set suggestedCause to null." Current. See `prompts/finding-analysis/CHANGELOG.md` and docs/decisions/0003. |

Every live call stores its exact rendered system and user text, image IDs and hashes, raw model output and validation result in `data/runs/<runId>/model-calls/<findingId>.json` (recorded runs keep theirs under `fixtures/recorded-runs/`). The structured-output JSON schema sent with each call is derived from `AnalysisResponseNoCauseSchema` / `AnalysisResponseSchema` in `packages/contracts/src/analysis.ts`.

## Development prompts (Phase 0 build session, 2026-10-20)

Built with Claude Code (model: Claude Opus 5.5) in the repository, following `CLAUDE.md` and the planning documents. The planning package itself (BUILD_PLAN, PROTOTYPE_OCT22, BACKLOG, EVALUATION_PLAN, SOURCE_NOTES, START_HERE_PROMPT) was prepared before this session; its initial build prompt is in `docs/START_HERE_PROMPT.md`.

Team member's prompts in the build session, verbatim, in order (housekeeping messages about installing an unrelated plugin are omitted):

1. "Start the build for release lens."
2. "yes install pnpm, go native" (approving the written implementation plan `docs/superpowers/plans/2026-10-20-phase0-prototype.md` and inline execution)
3. "then set up env. i will set up mu claude api key. use haiku for api key work only. initial budget is 10 dollars only"
4. "also i am leaving for 2 hours. in my absence do the work that does not require my involvement"
5. "api key is there"
6. "after every milestone keep pushing progress to github so the others can see the progress"
7. "have you identified tasks which dont require my involvement and will take 2-3 hours to complete ?"

The assistant wrote the implementation plan, code, tests, fixtures (demo store builds, checkout flow, synthetic customer data) and these documents. Design rulings it made along the way are recorded in commit messages and `docs/decisions/`.

## Fixture generation

The demo store, its three candidate builds and the synthetic customer data ("Ada Testperson", "1 Synthetic Way, Testville") were written by the assistant from PROTOTYPE_OCT22 §4 within the prompts above; no separate generation prompt was used. Evaluator ground truth is in `eval/ground-truth/p0-cases.json` and is never sent to the model.

## Development prompts (custom targets session, 2026-10-21)

Built with Claude Code (model: Claude Sonnet 5.5, then Claude Opus 5.5) on branch `custom-targets`. The team member made all commits and pushes; the assistant made none. Team member's prompts that shaped the work, verbatim, in order (questions answered only in chat are omitted):

1. "okay how can i make it to test on real data? is it possible?"
2. "I can change code, I'm a teammate. if we can do option 3 in a day that would be best case senario"
3. "yes but different branch. first tell me how"
4. "Public hosts: are localhost plus an env allowlist OK? (I recommend yes.) : yes / First real target: your own app, or Testsmith? : yes testsmitsh / Tomorrow's demo: this branch won't be merged before it, and main stays as it is. Is that fine? : yes but you will not push commit or do anything with github!!! ONLY I WILL COMMIT AND PUSH CHANGES"
5. "done go ahead, again never commit or push anything"

The assistant proposed the design, wrote the code, tests, the Testsmith flow and these documents, and investigated the live-site results recorded in docs/decisions/0004. No model prompts changed; explanations in the Testsmith runs were deterministic (no API key configured).

## Development prompts (keyboard activation seed and AI evaluation plan, 2026-11-24)

Built with Claude Code (model: Claude Opus 5.5) on branch `feat/seed-keyboard-activatable`, off `pm-platform`. Abhinav's prompt, verbatim:

1. "\"Read docs/status/handoff-2026-11-24.md and continue.\" Also plan an AI eval and how would we measure them if they are not in the plan already? Look at PR number 3"

The assistant wrote cand-05, its tests, EVALUATION_PLAN §9 and decision 0008. No model prompts changed and no live model calls were made.
2. "yes open the PR against pm-platform. Don't do anything on the main. All the changes on main should be approved by Tavishi"
3. "start EV-02 on a new branch"

EV-02 was built on branch `feat/ev-02-claim-lint`. No model prompt text changed: the capture-limits string moved into `capture-limitations.ts` unchanged, so the prompt stays `finding-analysis/v2`. No live model calls were made; the replay re-scored saved output only.
4. "Push everything to GitHub now for Tavishi to review and approve. Then we'll take a little break and then go on to the next steps When I tell you later"
5. "start EV-01 on a new branch."

EV-01 was built on branch `feat/ev-01-eval-harness`. No model prompts changed and no live model calls were made; the only model output used is saved output, replayed.
6. "do it" (approving the 12-call live batch and the PR). The batch was refused by the API (invalid key); no model output was produced.
7. "done" (after replacing the API key). The approved 12-call batch was rerun; results are in `eval/results/2026-11-24-live-dev-v1/`.
8. "do it and continue working" (approving: widen the assistive-tech disclaimer, allow unknown-framed causes in uncertainties, make evidence IDs harder to mis-copy).

**Model prompt changed:** `prompts/finding-analysis/v3/` = v2 plus four lines: evidence IDs are short bracketed labels to cite exactly, and keyboard observations list each Tab stop's role and name as the browser exposes them, not what a screen reader announced (none was run). The capture-limits text adds the Tab-stop sentence and says "full accessibility tree". The assistant wrote v3; v1 and v2 are unchanged.
9. Answers to two questions: pointer cancellation reports a failed check (not evidence only); run the v3 live batch (results in `eval/results/2026-11-24-live-dev-v1-v3/`).

Pointer cancellation (decision 0009) was built on branch `feat/pointer-cancellation` from answer 9 above. No model prompt changed; the profile label and the observation text the model sees gained the slide-off description.
10. "do it and continue working" (approving: prompt v4, a cand-06 case in the next live batch, handoff task 3).

**Model prompt changed:** `prompts/finding-analysis/v4/` = v3 plus three lines stating the output limits (6 observations, 4 uncertainties, 4 next checks; title 120, summary 500, other text 600 characters). v1–v3 are unchanged.

Accessibility-tree diff (decision 0010) was built on branch `feat/a11y-tree-diff` from answer 10. No model prompt changed, and the tree isn't sent to the model.

## Development prompts (demo scenarios and model comparison, 2026-11-29)

Built with Claude Code (model: Claude Opus 5.5) on branch `feat/demo-scenarios`, off `main`. Abhinav's prompts that shaped the work, verbatim, in order (questions answered only in chat are omitted):

1. "Let's focus on what we can show in the demo and how the frontend would look. It has to be a working prototype and a demo video. The demo video will come later but how would the working frontend look?"
2. The course brief and final-presentation rubric, pasted.
3. "Two things: 1. Evals should play a very strong part in it. 2. Whatever we show it should be visually understandable. If I'm saying, \"Okay, mouse testing,\" nobody is going to understand it. But if we build a small prototype of a before-launch and after-launch, in which we can show our project working on it, that is what we are aiming for."
4. "Yeah I don't mind spending the money. I have a lot of Claude Code credits. What I want is two things, if possible: - Three different examples of before and after, testing three different scenarios, evaluated in a technical way so we use pass@K, pass-power-K, or something like that (LLM as a judge or whatever). - If possible maybe evaluate the differences between two or three Claude models, like Haiku, Opus, and maybe ChatGPT, Luna, and Terra (cheap models of ChatGPT because I don't have credits there). Something around that"
5. "yes, go with this plan and write the design. Also I remember asking about whether, if somebody has jitters or accessibility issues, that is still implemented if their hand shakes or something"
6. "I am okay to stay up all night. Let's finish this, all of it, today"
7. "Whatever you do don't do it on the main. Do it on a branch. Keep the original project preserved"
8. "Once you have written the build doc, you know the goal. Keep iterating until you reach it"

The assistant wrote the design (decision 0012), the three apps, replay, Evals page, evaluation code, tests and these documents; a subagent reviewed the design and one read OpenAI's documentation. The explanation prompt is unchanged (`finding-analysis/v4`). **New prompt:** `prompts/claim-judge/v1/system.txt`, written by the assistant, used only by the evaluation judge. Paid calls: 92 explanation calls (Haiku 5.5, Opus 5.5) and 99 judge calls (Sonnet 5.5), plus one live Haiku run in the app.
9. "yes, fix the e.g. bug and mark the scores."
10. "Also it's not very UX-friendly. First of all I can't see the prototypes you have built, and we would need to show that this is the old flow and this is the new flow. Right now most AIs can do is tell the difference between API, HTML, and CSS differences but now we can do a regression test as well. All of that should be visible and it's also not very intuitive. If a new person looks at it, they are not going to understand a thing. Redesign the frontend for how to show it, including being able to show the before-and-after prototypes, and follow the Nielsen heuristics to make it more user-friendly."

From 9 and 10 the assistant fixed the claim checker's sentence splitting and built the walk-through redesign (decision 0013). No model prompt changed and no paid call was made.
11. "When we say a release on the phone, there should actually be a small phone simulator shown before and after. It should visually showcase what the problem is and how the AI is testing it and what evals it ran against so that we have some level of confidence"

From 11 the assistant built decision 0014. The UI says a real browser tests and the AI explains, because that is what happens. No model prompt changed. Three live Haiku calls were made while checking the screens (one was withheld by the checker for length).
12. "The phone screen should be clickable, like a clickable prototype, and not just like renders similarly for the website, build a simple HTML/CSS"

From 12 the assistant replaced the preview servers with generated, clickable HTML/CSS prototypes. No model prompt changed and no paid call was made.
13. "What are the evals we are running on this?" (answered, nothing built)
14. "Evaluate the project against the rubric which I gave you..." (answered, nothing built)
15. "the visual designs are not goof enough and also there is no way to visually show what changes have been made. it looks like the same flow" (decision 0015)
16. "add to github branch." (the two made-up fixture files)
17. "Getting there. Can you add the 300, 400% zoom option for test as well? Also when the results come, structure it how a product manager would want to see it. Right now the results are not very clear so the output has to be much more coherent and much more understandable" (decision 0016)
18. "Also what other test cases can be built in?" (answered, nothing built)
19. "yes, build those two and rerun the AI evals. also add a reset demo button" (decision 0017; 100 explanation calls and 110 judge calls, about $5.54)
20. "see whats changed should be later" (decision 0017, step order)
21. "the results page is still not good enough. first of all it does not give details it needs to. second where is the eval set. how do i trust its accuracy" (decision 0018). Two AI agents wrote and labelled the unseen releases; their brief is `eval/unseen/BRIEF.md`. No model prompt changed and no paid call was made.
22. "put the new results page in my app now"
23. Requests to review the slides, update the speaking script for slides 1–4, and write a prompt for another assistant to edit the deck. An AI agent reviewed the slides and the assistant wrote the new script text.
