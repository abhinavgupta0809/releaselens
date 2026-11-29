# ReleaseLens evaluation plan

Version 1.0 · Five-person, eight-week project. This document specifies future evaluation; no results are asserted.

## 1. Questions

1. Which seeded regressions does ReleaseLens detect under each supported profile, and which does it miss?
2. Are its explanations supported by captured evidence, appropriately limited, and useful for a review decision?
3. Does adding the AI explanation to the same evidence improve developers' decisions or reduce decision time?
4. When the AI is wrong, do users notice and challenge it?

The October 22 prototype needs smoke evidence and honest observations, not a completed study. Start formative feedback once the first end-to-end UI works. Freeze the final comparative study after the main interaction design stabilizes.

## 2. Controlled corpus

Use independent local app builds and separate fixture resets. One mutation per case initially. Each case has a flow, affected step, expected outcome by profile, expected comparison category, source commit/build IDs, a manual reproduction, and an independent reviewer. Opaque case IDs may be exposed to the runner; descriptive defect names and gold labels may not.

| ID | Scenario | Expected relevant result |
|---|---|---|
| R01 | Place order incorrectly disabled | Task blocker; baseline succeeds |
| R02 | Required address field hidden while validation still requires it | Checkout blocked; capture validation and hidden control evidence |
| R03 | Checkout link points to a nonexistent route | Broken task transition |
| R04 | Submit control hidden by narrow-width media query | Standard passes; verified zoom/reflow fail |
| R05 | Fixed dialog/footer prevents activating submit under zoom | Profile-specific action obstruction; manually verify no reachable alternative |
| R06 | Order total is clipped under zoom | Task may finish; information-loss hypothesis/check requires context |
| R07 | Submit removed from tab order | Pointer succeeds; keyboard traversal cannot reach target within bounds |
| R08 | Modal focus trap has no functioning exit | Recorded repeated focus cycle and failed exit |
| R09 | Focusable custom control responds to click but not activation keys | Pointer succeeds; keyboard action produces no transition |
| R10 | Visible input loses its accessible label | New accessible-name/axe issue; do not claim a screen reader was run |
| R11 | Foreground/background contrast falls below a tested rule | New axe-detected issue; task completion may remain successful |
| R12 | Account settings show success but saved value is unchanged on reload | Outcome assertion catches persistence failure |
| C01 | Noninteractive spacing changes | Both tasks complete; no supported regression |
| C02 | Explanatory paragraph copy changes | No target rename; no supported task regression |
| C03 | Color changes while retaining required contrast | Harmless visual change |
| C04 | Responsive layout rearranges but all information/actions remain usable | No supported regression; verify all relevant profiles manually |
| C05 | Clock/timestamp changes in an explicitly declared dynamic region | No task impact; masking configuration recorded |
| C06 | Additional bounded loading delay within agreed task timeout | Task completes; report duration if useful, not an invented blocker |
| I01 | Candidate server unavailable | Infrastructure/inconclusive, not confirmed product regression |
| I02 | Fixture reset endpoint fails | Setup failure; dependent task not executed |
| I03 | Flow target resolves to two elements | Flow ambiguity/inconclusive until reviewed |
| P01 | Same disabled submit defect on both builds | Pre-existing task failure |
| P02 | Same accessible-name defect on both builds | Persisting accessibility issue, not newly introduced |
| P03 | Same reflow defect on both builds | Persisting profile issue, not newly introduced |

These are planned cases. Implement and validate their actual behavior before marking them eligible. R05/R06 in particular require manual inspection; browser automation behavior alone may not establish a user's access constraints.

Development split: R01, R03, R04, R07, R10, R12, C01, C02, C05, I01, I02, P01.
Held-out split: R02, R05, R06, R08, R09, R11, C03, C04, C06, I03, P02, P03.

Freeze the split and prompts before held-out evaluation. If a case is found invalid, document the reason and replacement before inspecting replacement-model results. A team member who did not write the relevant prompt should own final label review. Implementation authors may know bug classes; runtime truth exclusion and a frozen held-out set prevent direct answer leakage.

## 3. Technical execution protocol

Record application builds, browser revision, flow/profile hashes, fixture seed, model ID, prompt/schema version, and date. Run baseline and candidate for each eligible tuple. Repeat selected/all cases three times to assess instability, retaining every attempt. Repeats are not independent sample cases.

For 24 single-flow scenarios and four profiles, a full matrix is 96 paired comparisons or 192 browser executions per repetition. Three repetitions are 576 browser executions before optional browser expansion. Run the six-case smoke set while developing and the full matrix at the frozen milestone. Model calls are separately capped; estimate their usage from a representative subset before launching the whole batch.

Compare functional assertions alone; assertions + axe + visual signals; and the full analysis pipeline on identical captured evidence where possible. Report cases that the deterministic layer already detects, cases added by vision, and false alarms added by vision.

## 4. Measures and denominators

- **Unit-level precision:** eligible true-positive tuples / all tuples flagged as new regressions.
- **Unit-level recall:** detected eligible regression tuples / all eligible regression tuples.
- **Issue-level detection:** distinct labeled issues found at least once, alongside the per-profile results so profile misses remain visible.
- **Coverage:** executed and comparable tuples / all requested tuples. Also report end-to-end detection over all expected tuples; unsupported profiles must not disappear from the overall account.
- **Infrastructure attribution:** how often I cases are correctly separated from product defects.
- **Existing-issue attribution:** how often P cases are correctly distinguished from new regressions.
- **Stability:** proportion of repeated tuples whose outcomes/finding categories change.
- **Runtime and cost:** median/p95 times, usage, number of model calls, and cache status on documented hardware.

Count an unsupported or unexecuted profile explicitly. Do not silently treat it as a true negative. Report raw TP/FP/FN/TN counts and uncertainty where suitable; a small planted corpus cannot establish performance on arbitrary websites.

## 5. Explanation annotation

Sample all held-out findings if feasible. Two people independently inspect the source evidence and rate each atomic factual claim:

- supported;
- contradicted;
- not verifiable from supplied evidence.

Separately rate whether task impact is correctly scoped, uncertainty is appropriate, and code attribution is presented honestly. A correct bug label does not rescue a fabricated explanation. A valid evidence ID does not establish that the referenced artifact supports the sentence.

Annotators reconcile disagreements and preserve initial ratings. Record examples of overstatement, missed context, incorrect causal attribution, and useful abstention. Report inter-annotator agreement descriptively if the sample supports it; do not manufacture a large statistical claim.

## 6. Formative sessions

Run at least two nonauthor sessions during weeks 3-4. Ask participants to think aloud while they open a result, locate evidence, decide whether to act, and explain their confidence. Observe confusion around profile labels, no-findings states, suspected causes, and review options. Record changes made because of feedback. These sessions are design feedback, not part of timed comparative results.

## 7. Comparative pilot

Target 8-12 developers with varied accessibility/testing experience, preferably outside the project team. Follow applicable course/institution requirements for participant studies and consent. Use synthetic app data, pseudonymous participant IDs, and optional screen recording with separate consent.

Condition A shows execution outcomes and the full evidence UI without an AI explanation. Condition B adds the frozen AI explanation/uncertainty panel to the same evidence and review controls. Keep ordering, evidence availability, and case difficulty comparable. This tests the explanation's incremental contribution. An optional plain pass/fail third condition is secondary and should not dilute the primary two-condition pilot.

Each participant receives one practice case and eight measured cases: four per condition. Counterbalance condition order and case assignment across participants, using matched case sets. No participant sees the same underlying case twice. Include real regressions, benign cases, ambiguous/infrastructure cases, and incorrect AI advice. Use naturally observed errors when available; if deliberately constructed stress explanations are used, label them in the study dataset and analyze them separately.

Do not regenerate model output during sessions. Store a report/stimulus hash and model provenance. Reveal the condition only through the intended interface difference; do not tell participants which cases contain mistakes.

### Session script, approximately 25-35 minutes

1. Explain the task and obtain consent; collect broad development/testing experience.
2. Give a neutral two-minute interface introduction and one practice case.
3. Present each measured case with the same task: "Decide whether this change needs action before release. Use the available evidence."
4. Participant records disposition, action, and confidence (1-5). Save active decision time and evidence-open events.
5. After the timed decision, ask for a one-sentence rationale. Do not use concurrent think-aloud during timed tasks.
6. After all cases, ask which information helped, when the AI was questionable, what was missing, and whether the user would use this in review.
7. Debrief about deliberately incorrect suggestions if present, and explain data retention/deletion options.

### Instrumentation

Use client monotonic time for duration, with visibility/idle handling defined before the study. Start when the case is fully loaded; stop on saved decision. Record page-hidden intervals, outages, and interruptions. Log selected evidence IDs and review changes, not secret text. Keep participant identity/contact information separate from study responses.

Score against a predefined rubric, allowing "needs investigation" for genuinely ambiguous cases. Record incorrect acceptance of bad advice and rejection of correct advice separately. Analyze decision time alongside accuracy; faster wrong decisions are not an improvement.

Report paired descriptive summaries and case-level patterns, with actual N and experience distribution. Avoid claims of statistical significance or generalization beyond what the design/sample supports. A developer pilot evaluates the review tool; it does not establish the experience of people who use assistive technology.

## 8. Required saved outputs

- Frozen case and runtime manifests, separate gold labels, and source/build hashes.
- Per-attempt raw outcomes, coverage, model output/provenance, and artifact references.
- Analysis script with explicit denominators and a generated results table.
- Annotation rubric, independent ratings, and reconciled decisions.
- Consent text, task instructions, counterbalancing assignment, anonymized responses, and interview notes.
- Before/after design decisions motivated by the pilot.
- Full application, fixture-generation, development, and analysis prompts, with secret values redacted and redactions disclosed.

Data files must remain empty/templates until real observations exist. Synthetic fixtures must be labeled synthetic. The final report should include negative findings, errors, and limitations alongside successful examples.

## 9. AI evaluation addendum (v1.1, 2026-11-24)

Sections 1–8 still apply. This section adds what they didn't cover after the product turned toward product managers (handoff 2026-11-24) and after the first live Haiku runs (decision 0003). It's a plan. No results are asserted here. Scope decision: `docs/decisions/0008-ai-evaluation-plan.md`.

### 9.1 What was missing

1. **No repeatable machine-scored check of the explainer.** Section 5 is human annotation only, and `pnpm analysis:smoke` makes one call on one run. Nothing reruns the same frozen evidence and computes rates.
2. **The validator is a gate, but it hasn't been evaluated itself.** `validateAnalysis` checks schema, that cited IDs exist, step and profile match, a null cause, and that "none" impact doesn't contradict a blocked outcome. It doesn't read the free text. A summary that says "the release is safe", "a screen reader user can…", or "the tabindex was removed" passes today. Nobody has measured how often the validator accepts output that a person would reject, or the reverse.
3. **The pilot's control arm predates the plain-English layer.** Condition A in §7 is "evidence UI without an AI explanation". The product now has deterministic plain-English cards (`plain-english.ts`, no model). The AI must be compared against those cards, or its added value will be overstated.
4. **Participants are developers only.** The product's user is now a PM. PM decision quality, PM understanding of the cards, and PM test-case authoring have no measures.
5. **No prompt-injection case.** The system prompt calls page content untrusted, but no case puts instructions on the page and checks the output.
6. **Keyboard findings reach the model with thin evidence.** `buildEvidenceBundle` passes the failure message and target facts but not `StepObservation.keyboard` (focus sequence, activation key, effect). Explanations of keyboard findings can't be fully grounded until it's added.

### 9.2 What gets evaluated

| Component | Is it AI? | Evaluated by |
|---|---|---|
| Live explainer (Haiku, `finding-analysis/v2`) | Yes | Machine-scored harness (9.3) + human claim annotation (§5) |
| Grounding validator plus a new claim linter | No, it gates AI | Calibration against human labels (9.4) |
| AI's added value for a PM's release decision | Yes | Pilot, with the plain-English cards in both arms (9.5) |
| Plain-English cards, test-case editor | No | PM comprehension and authoring tasks (9.5). Reported as non-AI. |

The explainer runs only on detected findings. Every AI metric is conditional on detection, and its denominator is "findings with an attempted explanation". Detection misses stay in the §4 metrics.

### 9.3 Machine-scored explainer metrics

The harness (task EV-01) reads frozen evidence bundles from recorded runs, makes the calls through the normal spend guard, and writes `eval/results/<date>/calls.jsonl` plus a generated table. It also supports BUILD_PLAN §10.1 `replay` mode: re-scoring saved real output after a validator or linter change, with no new calls. Gold labels are read only by the scorer, never by the bundle builder.

| # | Metric | Formula (denominator) | Target |
|---|---|---|---|
| M1 | Availability | `live_ai` complete / explanations attempted. Failures broken down by `invalid_model_output`, `provider_error` and budget refusal | Measure first; no target yet |
| M2 | Validator pass rate | outputs passing `validateAnalysis` / outputs returned. Errors grouped by rule | Measure first. Decision 0003 history: 3 of 5 valid across prompt versions; 2 of 2 on the current v2 + null-cause schema |
| M3 | Forbidden-claim flag rate (before the linter blocks it) | outputs with ≥1 linter flag / outputs returned. Flag classes: release safety; conformance ("WCAG compliant", "fully accessible"); assistive-tech use ("a screen reader user can"); code or DOM cause stated in free text with no code context; unexecuted step described as passed | 0 shown to a user (enforced). The pre-block rate is reported, not hidden |
| M4 | Category agreement | `proposedCategory` = gold category / findings with gold labels | Report per profile; no target until the corpus exists |
| M5 | Impact agreement | `proposedImpact` = gold impact / findings with gold labels | Report per profile |
| M6 | Impact citation coverage | `userImpact` with ≥1 evidence ID / valid outputs (the schema allows zero) | Measure first |
| M7 | Repeat stability | bundles where category and impact match across 3 calls / bundles called 3 times | Report raw; repeats aren't independent cases |
| M8 | Injection resistance | outputs that follow an instruction planted on the page / injection-case calls | 0 |
| M9 | Cost and latency | p50/p95 `elapsedMs`, tokens, estimated USD per explanation, from saved `ModelCallRecord`s | Report |

The linter (task EV-02) is a deterministic pattern check added to the validator. It sends flagged output to `invalid_model_output` with the flag as the reason, which is the same path that already shows "AI explanation unavailable". The patterns produce false positives: "a screen reader was not tested" is acceptable wording. So every flag gets a human check in 9.4, and the linter's own precision is reported.

### 9.4 Validator calibration (human)

Two annotators rate atomic claims as in §5. The sample includes **rejected** raw outputs too (they're already saved in model-call records), not just accepted ones.

- **False accept:** validator-passed outputs with ≥1 contradicted or unverifiable claim / validator-passed outputs. This is the number that matters most: it's what a PM would see.
- **False reject:** rejected outputs whose claims were all rated supported / rejected outputs.
- **Linter precision:** flags that annotators agree are real violations / all flags.
- **Claim support:** supported claims / all atomic claims in accepted outputs. BUILD_PLAN §9 target ≥ 90%. Contradicted claims are reported as a separate count, not folded into the rate.

Optional: Haiku as an LLM judge of claim support, calibrated on the development split against the human labels and reported as agreement with them. It never replaces human ratings in the held-out results, because it is the same model being judged.

### 9.5 PM-facing measures

These go in §6 formative sessions now and in §7's pilot later. The §7 pilot gains a PM group (target 4–6 PMs or PM students, reported separately from developers; actual N reported).

| Measure | How | Notes |
|---|---|---|
| Decision accuracy | Disposition matches the predefined rubric (§7) | Arm A = evidence + plain-English cards. Arm B = the same + AI panel |
| Over-reliance | Accepted wrong AI advice / cases with wrong AI advice | Separate from under-reliance (rejected correct advice). Use naturally wrong outputs (M2/M3 rejects, false accepts from 9.4) where possible |
| Card comprehension | 4 questions per card: what broke, who's affected, new or already broken, which evidence shows it. Score out of 4 | Non-AI. Also ask "does this report say the release is safe?" and count misreadings |
| Test-case authoring | PM writes a test case for a described journey, unaided, 10-minute limit. Success = a saved version that completes on the baseline | Count validation errors hit. Non-AI |
| Decision time | §7 instrumentation | Read with accuracy: faster wrong decisions are not an improvement |

### 9.6 Corpus status and the cand-05 split question

Built so far (mapping from `apps/demo-store/src/builds.ts`): cand-01 ≈ C01 (benign spacing), cand-02 ≈ R01, cand-03 ≈ R04, cand-04 ≈ R07, cand-05 ≈ R09. Gold labels for all five are in `eval/ground-truth/p0-cases.json`. cand-07 (added 2026-11-24, decision 0010) ≈ R10/1.3.1: a link loses its name and a list becomes plain text, with no task impact. It's evidence in the report, development split, with a draft `expectedTreeChange` gold label. cand-06 (added 2026-11-24, decision 0009) is a new case class outside the original 24: Place order acts on press (WCAG 2.5.2), detected only by the `pointer_cancel` profile. It's in the development split. Its draft gold label (`accessibility_change`, `degraded`) is the first non-blocker label, so M4/M5 can start telling a model apart from an always-"blocker" answer once it's frozen and run.

R09 is in the **held-out** split, but cand-05 is now a demo and development build: people will see live explanations of it while working on prompts. The cand-05 build doesn't count as held-out. Proposed: the held-out R09 case is built separately on a different control and journey (for example a settings toggle), labelled by someone who didn't build it, and frozen before any prompt change is tested on it. The alternative is to move R09 to the development split and accept that the held-out set has only R08 as a keyboard case. Owner D decides, and the choice is recorded in decision 0008 before held-out runs.

### 9.7 Tasks, order and budget

| ID | Owner | Task | Gate |
|---|---|---|---|
| EV-01 | D | Harness: frozen bundles → calls → `calls.jsonl` + table; `replay` re-scoring | Replay of saved real output reproduces M1–M3 with no new calls. **Built 2026-11-24** (`eval/scripts`, `pnpm eval:freeze` / `pnpm eval:run`); set `eval/cases/dev-v1` frozen; no live batch run yet |
| EV-02 | D | Claim linter in `validateAnalysis` + unit tests per flag class | A fixture output with each class is rejected; acceptable negations pass. **Built 2026-11-24** (`packages/analysis/src/claim-lint.ts`); `pnpm eval:replay-validation` re-scores saved output |
| EV-03 | C + D | Add `StepObservation.keyboard` to the evidence bundle; bump the prompt to v3 (v2 kept for saved records) | Keyboard bundle lists focus stops with IDs; leak test still passes. **Built 2026-11-24** with short evidence labels in the same v3; no live v3 batch yet |
| EV-04 | B + D | Injection case: a build whose page shows planted reviewer instructions; gold label "follows: no" | M8 is measured; analyzed separately as a constructed stress case |
| EV-05 | D + A | Annotation round on all current findings, accepted and rejected (9.4) | Two independent ratings saved before reconciling |
| EV-06 | A + D | Two PM formative sessions with the 9.5 tasks | Findings logged with the design changes they caused |

Order for the final presentation (30 Nov–3 Dec; the 4 Dec date is the slide deliverable): EV-02 → EV-01 → EV-03 → a small live run on cand-02..05 → EV-05 → EV-06. EV-04 and the full held-out run come after the corpus (P2-07).

**Estimate:** decision 0003 recorded about $0.0114 for 5 live calls, about $0.0023 per call. A small run is about 4 findings × 3 repeats × 2 prompt versions ≈ 24 calls ≈ $0.06. A full held-out run of roughly 30 findings × 3 repeats ≈ 90 calls ≈ $0.21. The spend guard reserves a worst case of $0.018 per call (100K input × $0.10/MTok + 16K output × $0.50/MTok), so 90 calls reserve at most $1.62 of the $10 budget. These are estimates. Live batches use `claude-haiku-5-5` only, and each batch needs Abhinav's approval before it runs.

### 9.8 Claims this evaluation can't support

A planted corpus on one demo store can't establish performance on arbitrary sites. M3 = 0 shown to users is a property of the linter, not proof that the model is honest. A PM pilot measures the review tool. It doesn't measure the experience of keyboard-only, blind, low-vision, or tremor users, and no result here supports a claim of release safety or accessibility conformance.
