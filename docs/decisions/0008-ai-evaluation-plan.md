# 0008 — AI evaluation plan for the PM product

Date: 2026-11-24 · Status: proposed (branch `feat/seed-keyboard-activatable`) · Backlog: P2-06, P2-07, P3 D tasks; adds EV-01..06

## Context

EVALUATION_PLAN v1.0 covered detection, human claim annotation and a developer pilot. Since then the product's user became a PM, a deterministic plain-English layer was added, and live Haiku output was rejected twice by the validator (decision 0003). The plan had no machine-scored explainer check and no evaluation of the validator itself. Its pilot control arm also predates the plain-English cards.

## Decisions

1. Add EVALUATION_PLAN §9: metrics M1–M9 for the explainer, a validator calibration that includes rejected outputs, PM-facing measures, and tasks EV-01..06.
2. Add a deterministic claim linter to the validator (EV-02), so release-safety, conformance, assistive-tech-use and free-text code-cause claims are blocked like other invalid output. The pre-block rate is reported.
3. Both pilot arms include the plain-English cards. The AI is evaluated for what it adds beyond them.
4. `cand-05` (R09 class) is a development and demo build and doesn't count as held-out. **Open for owner D:** build a separate held-out R09 case on a different control, or move R09 to the development split. Record the choice here before any held-out run.
5. Live evaluation batches use `claude-haiku-5-5` only, within the $10 budget, and each batch is approved by Abhinav first.

## Consequences

- Before EV-02, a summary claiming the release is safe would have passed the validator. The PM report's `/safe/i` E2E checks cover only the deterministic text, which E2E runs with model calls off.
- EV-02 (built 2026-11-24, branch `feat/ev-02-claim-lint`): `lintClaims` checks five classes sentence by sentence. `release_verdict` applies to every field. `conformance`, `assistive_tech`, `code_cause` and `unexecuted_passed` skip `nextChecks`, because a suggested check is not a claim. Disclaimers pass: conformance with "doesn't show/establish/…", assistive tech with a negation plus a testing verb ("not a screen-reader test"). A code or DOM term passes when the supplied text (task, profile label, capture limits, observations) already contains it. Errors read `claim: <class> in <field>` and never repeat the matched wording, because the report displays them.
- Replay of the 7 saved real Haiku outputs (`pnpm eval:replay-validation`): the first draft flagged all 7, because the model repeats the prompt's capture limits ("No DOM snapshot … is included"). With the capture limits counted as supplied text: 5 passed when saved and pass now, 2 were rejected and still are (for the existing suggestedCause rule), 0 claim flags. Seven outputs on two bug types are far too few to estimate the linter's precision. That is EVALUATION_PLAN §9.4's job.
- Known gaps: the rules work one sentence at a time, so a claim split across sentences, or a paraphrase not in the patterns ("works for everyone"), gets through. The negation rule for assistive tech accepts "screen reader users can't be tested here" style sentences.
- Adding focus-sequence evidence (EV-03) changes the prompt input, so it is prompt v3. Saved v2 records remain valid and cite v2.
- EV-01 (built 2026-11-24, branch `feat/ev-01-eval-harness`): a frozen case is the run manifest plus the hash-checked screenshots of one finding, with no expected answer. The bundle is rebuilt at call time, so a bundle change (EV-03) runs on the same evidence and shows as `bundleChanged`. Live mode goes through `createExplainerFromEnv`, the same prompt, spend guard, redaction and validator as the app. It refuses any model other than `claude-haiku-5-5` and runs nothing without `--yes`. Only `eval/scripts/lib/score.ts` reads ground truth; a test checks that the case and call modules don't. M7 counts as repeats only calls with the same bundle, prompt and model. A first version grouped by bug and reported 2/2 stable from calls that were really different runs and prompt versions.
- Gold labels gained `expectedFinding` (category and impact per profile). All are drafts by one author until a second person reviews them. Every current case is a `task_blocker` with impact `blocked`, so M4 and M5 can't yet tell a model that understands the case from one that always answers "blocker".
