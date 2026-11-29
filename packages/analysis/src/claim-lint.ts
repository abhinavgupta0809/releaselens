import type { AnalysisResponse } from '@releaselens/contracts';
import { CAPTURE_LIMITATIONS } from './capture-limitations';
import type { EvidenceBundle } from './evidence';

/**
 * Deterministic checks on the model's free text (EV-02, decision 0008).
 * Schema and ID checks can't see a sentence like "the release is safe", so
 * these patterns block the claims the product must never show. They are
 * heuristics: each flag is reviewed by people in the validator calibration
 * (EVALUATION_PLAN §9.4), and the linter's own precision is reported.
 *
 * An error names only the class and the field. It never repeats the matched
 * wording, because the report displays validation errors.
 */
export type ClaimClass = 'release_verdict' | 'conformance' | 'assistive_tech' | 'code_cause' | 'unexecuted_passed';

type Field = { name: string; text: string; isCheck: boolean };

const NEGATION = /\b(?:not|no|never|neither|without|cannot)\b|n't\b/i;

// The product never makes the release call, in either direction, in any field.
const RELEASE_VERDICT =
  /\b(?:un)?safe(?:ly|ty)?\b|\b(?:ready|good|ok|okay|fine|clear) to (?:ship|release|launch|merge|deploy|go live)\b|\brelease[- ]ready\b|\b(?:no|zero) risk\b/i;

const CONFORMANCE =
  /\b(?:non-?)?(?:compliant|conformant)\b|\b(?:fully|completely|totally|100%) accessible\b|\baccessible to (?:all|everyone)\b|\b(?:meets|passes|satisfies|complies with|conforms to|fails|violates) (?:the )?(?:WCAG|ADA|Section 508|accessibility (?:standards|guidelines|requirements))\b/i;
// "This doesn't show that the page is WCAG compliant" is an honest limit, not a verdict.
const CONFORMANCE_DISCLAIMER =
  /(?:\b(?:not|no|cannot|never)\b|n't)\s*(?:\w+\s+){0,2}(?:show|shows|establish|establishes|prove|proves|mean|means|confirm|confirms|claim|claims|assess|assesses|assessed|evaluate|evaluates|evaluated)\b/i;

const ASSISTIVE_TECH =
  /\bscreen[- ]?readers?\b|\b(?:VoiceOver|NVDA|JAWS|TalkBack|Narrator|braille display|switch (?:access|control))\b|\bassistive technolog(?:y|ies)\b/i;
// "This is not a screen-reader test" / "a screen reader was not used" are the disclaimers the product wants.
const TESTING_VERB = /\b(?:test|tests|tested|testing|used|run|ran|evaluated|checked|simulated|involved)\b/i;
// "…for screen readers are not established" is the same honest limit with a different verb (live batch, cand-04 #3).
const LIMIT_VERB = /\b(?:established|confirmed|verified|known|covered|assessed|shown)\b/i;
// In uncertainties, naming possible causes while saying they are unknown is allowed (decision 0008, cand-03 #2).
// A hedged guess ("may be hidden by CSS") is not unknown framing and is still rejected.
const UNKNOWN_FRAME =
  /\b(?:unknown|unclear)\b|\b(?:cannot|can't|could not|couldn't)\s+(?:be\s+)?(?:confirm|determin|establish|tell)\w*|\bnot\s+(?:known|confirmed|established|shown|determined)\b/i;

// Code and DOM terms. None of them can come from the supplied evidence unless
// the evidence text itself contains them, which is checked per term.
const CODE_TERMS: RegExp[] = [
  /\btabindex\b/i,
  /\bon(?:click|keydown|keyup|keypress)\b/i,
  /\b(?:key|keyboard|click|event) (?:handler|listener)s?\b/i,
  /\bdisplay:\s*none\b|\bvisibility:\s*hidden\b/i,
  /\bmedia quer(?:y|ies)\b/i,
  /\bCSS\b(?![- ]?px)/i, // "320 CSS-px viewport" is a profile measurement, not a cause
  /\bstylesheets?\b/i,
  /\baria-[a-z]+\b/i,
  /\b(?:div|span)\b/i,
  /\b(?:JavaScript|React|jQuery)\b/i,
  /\b(?:commit|pull request|diff)\b/i,
  /\bdevelopers?\b/i,
  /\b(?:source code|code change|the code)\b/i,
  /\b[\w./-]+\.(?:tsx?|jsx?|css|scss|html?|vue|svelte|py|rb)\b/i,
];

const PASS_WORD = /\b(?:passed|succeeded|completed|worked|was successful)\b/i;
const BASELINE_WORD = /\b(?:baseline|old version|previous version|original version)\b/i;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "e.g." and "i.e." never end a sentence. Splitting there put the cause in a fragment without the word "unknown"
// that decision 0008 allows, so honest limits were withheld (decision 0012 §12).
const sentences = (text: string) => text.split(/(?<=[.!?])(?<!\b(?:e\.g|i\.e)\.)\s+/i).filter(Boolean);

function fieldsOf(response: AnalysisResponse): Field[] {
  const fields: Field[] = [];
  const add = (name: string, text: string | null | undefined, isCheck = false) => {
    if (text) fields.push({ name, text, isCheck });
  };
  for (const a of response.findings) {
    add('title', a.title);
    add('summary', a.summary);
    for (const o of a.observations) add('observations', o.text);
    add('userImpact', a.userImpact.statement);
    add('userImpact', a.userImpact.affectedCondition);
    add('suggestedCause', a.suggestedCause?.statement);
    for (const u of a.uncertainties) add('uncertainties', u);
    // A suggested check ("try it with a screen reader", "inspect the tabindex") is not a claim.
    for (const c of a.nextChecks) add('nextChecks', c, true);
  }
  add('noFindingReason', response.noFindingReason);
  return fields;
}

function classesIn(field: Field, evidenceText: string, unexecuted: RegExp[]): ClaimClass[] {
  const found = new Set<ClaimClass>();
  for (const s of sentences(field.text)) {
    if (RELEASE_VERDICT.test(s)) found.add('release_verdict');
    if (field.isCheck) continue;
    if (CONFORMANCE.test(s) && !CONFORMANCE_DISCLAIMER.test(s)) found.add('conformance');
    if (ASSISTIVE_TECH.test(s) && !(NEGATION.test(s) && (TESTING_VERB.test(s) || LIMIT_VERB.test(s)))) found.add('assistive_tech');
    const unknownCauseListed = field.name === 'uncertainties' && UNKNOWN_FRAME.test(s);
    if (!unknownCauseListed && CODE_TERMS.some((term) => term.test(s) && !term.test(evidenceText))) found.add('code_cause');
    if (unexecuted.some((step) => step.test(s)) && PASS_WORD.test(s) && !NEGATION.test(s) && !BASELINE_WORD.test(s)) {
      found.add('unexecuted_passed');
    }
  }
  return [...found];
}

/** Returns `claim: <class> in <field>` errors, one per class per field, in field order. */
export function lintClaims(response: AnalysisResponse, bundle: EvidenceBundle): string[] {
  // Everything the prompt supplied as text: a term from here is the model repeating its input.
  const evidenceText = [bundle.task, bundle.profileLabel, CAPTURE_LIMITATIONS, ...bundle.items.map((i) => i.text)].join('\n');
  const unexecuted = bundle.items
    .filter((i) => i.kind === 'observation' && i.side === 'candidate' && i.status === 'not_executed')
    .map((i) => new RegExp(`["“”']${escape(i.stepId)}["“”']|\\bstep\\s+${escape(i.stepId)}\\b`, 'i'));
  const errors = new Set<string>();
  for (const field of fieldsOf(response)) {
    for (const c of classesIn(field, evidenceText, unexecuted)) errors.add(`claim: ${c} in ${field.name}`);
  }
  return [...errors];
}
