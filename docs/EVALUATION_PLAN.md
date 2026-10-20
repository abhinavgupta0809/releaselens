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
