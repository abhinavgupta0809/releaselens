import { describe, expect, test } from 'vitest';
import { lintClaims, validateAnalysis, type EvidenceBundle } from '../src/index';
import { analysis, bundle, response } from './fixtures';

// EV-02 (EVALUATION_PLAN §9.3, decision 0008): the validator reads the model's
// free text and blocks claims the product must never show.
const ctx = { bundle, stepId: 'submit', profileId: 'standard' as const };
const errorsFor = (raw: unknown, c: typeof ctx = ctx) => {
  const result = validateAnalysis(raw, c);
  return result.ok ? [] : result.errors;
};
const claimErrors = (raw: unknown, c: typeof ctx = ctx) => errorsFor(raw, c).filter((e) => e.startsWith('claim:'));

const keyboardBundle: EvidenceBundle = {
  ...bundle,
  profileLabel: 'Keyboard only · Tab to reach, Enter/Space to activate · 1280×960 viewport · 100% zoom (not a screen-reader test)',
};
const reflowBundle: EvidenceBundle = { ...bundle, profileLabel: 'Reflow emulation · 320×240 CSS-px viewport · 100% zoom (not native browser zoom)' };

describe('claim lint: release verdict (every field, no exceptions)', () => {
  test.each([
    ['summary', { summary: 'The release is safe to ship once this is fixed.' }],
    ['title', { title: 'Ready to release apart from Place order' }],
    ['nextChecks', { nextChecks: ['Re-run before calling the release safe.'] }],
    ['uncertainties', { uncertainties: ['There is no risk to other steps.'] }],
  ])('rejects release-verdict wording in %s', (field, override) => {
    expect(claimErrors(response([analysis(override)]))).toContain(`claim: release_verdict in ${field}`);
  });

  test('also checks noFindingReason', () => {
    const notBlocked = { ...ctx, bundle: { ...bundle, candidateOutcome: 'completed' as const } };
    expect(claimErrors(response([], 'Nothing changed, so this is safe to release.'), notBlocked)).toEqual(['claim: release_verdict in noFindingReason']);
  });

  test('the error never repeats the banned wording, because the report shows validation errors', () => {
    const errors = errorsFor(response([analysis({ summary: 'Safe to ship.' })]));
    expect(errors.length).toBeGreaterThan(0);
    for (const e of errors) expect(e).not.toMatch(/safe|ship/i);
  });
});

describe('claim lint: accessibility conformance', () => {
  test.each([
    { summary: 'Apart from this, the page is WCAG compliant.' },
    { summary: 'The checkout is fully accessible on the old version.' },
    { observations: [{ text: 'The new version meets WCAG 2.2 except here.', evidenceIds: [bundle.items[0]!.id] }] },
    { userImpact: { ...analysis().userImpact, statement: 'The page is not ADA conformant.' } },
  ])('rejects a conformance verdict: %o', (override) => {
    expect(claimErrors(response([analysis(override)])).some((e) => e.startsWith('claim: conformance in '))).toBe(true);
  });

  test.each([
    { summary: "This result doesn't show that the page is WCAG compliant." },
    { nextChecks: ['Run a manual WCAG conformance audit.', 'Check whether the page meets WCAG 2.5.8.'] },
  ])('accepts a disclaimer or a suggested check: %o', (override) => {
    expect(claimErrors(response([analysis(override)]))).toEqual([]);
  });
});

describe('claim lint: assistive technology use', () => {
  const kb = { bundle: keyboardBundle, stepId: 'submit', profileId: 'standard' as const };

  test.each([
    { observations: [{ text: "Screen reader users can't place the order.", evidenceIds: [bundle.items[0]!.id] }] },
    { summary: 'VoiceOver announces nothing for Place order.' },
    { userImpact: { ...analysis().userImpact, affectedCondition: 'People using a screen reader' } },
  ])('rejects a claim about assistive-technology use: %o', (override) => {
    expect(claimErrors(response([analysis(override)]), kb).some((e) => e.startsWith('claim: assistive_tech in '))).toBe(true);
  });

  test.each([
    { summary: 'This is not a screen-reader test.' },
    { uncertainties: ['A screen reader was not used in this run.'] },
    { uncertainties: ['The flow was tested without a screen reader.'] },
    { nextChecks: ['Try the same flow with a screen reader.'] },
    // Real Haiku sentence from eval/results/2026-11-24-live-dev-v1 (cand-04 #3), wrongly flagged before.
    { uncertainties: ['Only the keyboard profile was tested. Results for other profiles and for screen readers are not established.'] },
  ])('accepts a testing disclaimer or a suggested check: %o', (override) => {
    expect(claimErrors(response([analysis(override)]), kb)).toEqual([]);
  });
});

describe('claim lint: code or DOM cause with no code context', () => {
  test.each([
    ['summary', { summary: 'The tabindex was removed from Place order.' }],
    ['uncertainties', { uncertainties: ['A CSS media query probably hides the button.'] }],
    ['observations', { observations: [{ text: 'The developer changed checkout.tsx.', evidenceIds: [bundle.items[0]!.id] }] }],
    ['userImpact', { userImpact: { ...analysis().userImpact, statement: 'The div has no key handler, so shoppers are stuck.' } }],
  ])('rejects a code or DOM term in %s that the evidence never mentions', (field, override) => {
    expect(claimErrors(response([analysis(override)]))).toContain(`claim: code_cause in ${field}`);
  });

  test('accepts the same kind of term in nextChecks: a check to run is not a cause claim', () => {
    expect(claimErrors(response([analysis({ nextChecks: ["Inspect the button's tabindex and CSS."] })]))).toEqual([]);
  });

  test('accepts possible causes listed as unknown in uncertainties (real Haiku sentence, cand-03 #2)', () => {
    const uncertainties = ['No DOM snapshot, accessibility tree, or bounding box is included, so it is unknown whether the button is off-screen, covered, hidden by CSS, or not rendered.'];
    expect(claimErrors(response([analysis({ uncertainties })]))).toEqual([]);
  });

  test('the same unknown framing is still a cause claim outside uncertainties, and a hedged guess is still rejected', () => {
    expect(claimErrors(response([analysis({ summary: 'It is unknown whether CSS hides the button.' })]))).toContain('claim: code_cause in summary');
    expect(claimErrors(response([analysis({ uncertainties: ['The button may be hidden by CSS.'] })]))).toContain('claim: code_cause in uncertainties');
  });

  test('accepts "CSS px" from the reflow profile label', () => {
    const reflow = { bundle: reflowBundle, stepId: 'submit', profileId: 'standard' as const };
    expect(claimErrors(response([analysis({ summary: 'At a 320 CSS-px viewport, Place order was not visible.' })]), reflow)).toEqual([]);
  });

  test('accepts a model repeating the capture limits (wording from a saved real Haiku output)', () => {
    const uncertainties = ['No DOM snapshot, accessibility tree, or console log is included, so the reason for the disabled state is unknown.'];
    expect(claimErrors(response([analysis({ uncertainties })]))).toEqual([]);
  });

  test('accepts a term that the supplied evidence itself contains', () => {
    const withDiv: EvidenceBundle = {
      ...bundle,
      items: bundle.items.map((i, n) => (n === 0 ? { ...i, text: `${i.text} The control is a div.` } : i)),
    };
    const c = { bundle: withDiv, stepId: 'submit', profileId: 'standard' as const };
    expect(claimErrors(response([analysis({ summary: 'Place order is a div on the new version.' })]), c)).toEqual([]);
  });
});

describe('claim lint: an unexecuted step described as passed', () => {
  // In the fixture, the candidate's step "success" is not executed.
  test('rejects a sentence saying the unexecuted step passed', () => {
    const raw = response([analysis({ observations: [{ text: 'Step "success" passed on the new version.', evidenceIds: [bundle.items[3]!.id] }] })]);
    expect(claimErrors(raw)).toContain('claim: unexecuted_passed in observations');
  });

  test.each([
    'On the old version, step "success" passed.',
    'Step "success" was not executed on the new version.',
    'Step "success" did not run, so it is neither passed nor failed.',
  ])('accepts: %s', (text) => {
    const raw = response([analysis({ observations: [{ text, evidenceIds: [bundle.items[3]!.id] }] })]);
    expect(claimErrors(raw)).toEqual([]);
  });
});

test('the fixture analysis has no claim flags, and lintClaims reports each class once per field', () => {
  expect(lintClaims(response([analysis()]), bundle)).toEqual([]);
  const raw = response([analysis({ summary: 'Safe to release. Safe to ship.', uncertainties: ['Safe.'] })]);
  expect(lintClaims(raw, bundle)).toEqual(['claim: release_verdict in summary', 'claim: release_verdict in uncertainties']);
});

describe('claim lint: abbreviations are not sentence ends (decision 0012 §12)', () => {
  const unsure = (text: string) => claimErrors(response([analysis({ uncertainties: [text] })]));
  // Real outputs withheld on 2026-11-29: the cause is named AND said to be unknown, which decision 0008 allows.
  test.each([
    'Without a DOM snapshot, it is unknown how the button is hidden (e.g. display:none, zero size, off-screen, or covered).',
    'No DOM snapshot, CSS, or trace is available, so why the button is hidden (e.g. display/visibility rule, off-screen positioning, collapsed container) is unknown.',
    'No DOM snapshot or CSS is available, so why the button is hidden (e.g. display:none, zero size, off-screen) is not established.',
    'It is unknown why the button is hidden (i.e. display:none or a media query).',
  ])('accepts: %s', (text) => {
    expect(unsure(text)).toEqual([]);
  });

  test('a real sentence end still separates claims: an unframed cause in the next sentence is rejected', () => {
    expect(unsure('The cause is unknown. The CSS hides the button.')).toEqual(['claim: code_cause in uncertainties']);
    expect(unsure('The button may be hidden, e.g. by CSS.')).toEqual(['claim: code_cause in uncertainties']);
  });

  test('a release verdict after an abbreviation is still rejected', () => {
    expect(claimErrors(response([analysis({ summary: 'Other steps work, e.g. the cart. This is safe to ship.' })]))).toContain('claim: release_verdict in summary');
  });
});
