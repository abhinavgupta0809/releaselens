// @vitest-environment jsdom
// Test data only: hand-built and recorded RunView objects.
import type { ExecutionAttempt, ProfilePair, Run, StepObservation } from '@releaselens/contracts';
import { cleanup, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { AccessibilityTreeChanges } from '../src/components/AccessibilityTreeChanges';
import { FailureCard } from '../src/components/CheckCard';
import { ResultsMatrix } from '../src/components/ResultsMatrix';
import { VerdictHeader } from '../src/components/VerdictHeader';
import { RunReport } from '../src/pages/RunReport';

afterEach(cleanup);

const recorded = (id: string): Run =>
  JSON.parse(readFileSync(resolve(__dirname, `../../../fixtures/recorded-runs/${id}/manifest.json`), 'utf8')) as Run;
const REGRESSION = 'run_mvhcpcp5_78a9ee'; // cand-02, standard: Place order disabled
const BENIGN = 'run_mvhcprzi_786dab'; // cand-01, standard: both complete
const REFLOW = 'run_mvhcpu0d_eef169'; // cand-03: standard ok, reflow hidden button, zoom400 unsupported

describe('VerdictHeader', () => {
  test('counts per check, never a release claim', () => {
    render(<VerdictHeader run={recorded(REFLOW)} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('1 of 3 checks failed on the new version · 1 not supported');
    expect(screen.getByText(/^Partially completed/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/safe/i);
  });

  test('benign run: zero failures, and the coverage line is kept', () => {
    render(<VerdictHeader run={recorded(BENIGN)} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('0 of 1 check failed on the new version');
    expect(screen.getByText('No regression detected in 1 completed comparison')).toBeTruthy();
  });
});

describe('ResultsMatrix', () => {
  test('steps after the failure read Not run, never Passed; unsupported reads Not supported', () => {
    render(<ResultsMatrix run={recorded(REFLOW)} />);
    const cell = (id: string) => screen.getByTestId(id).textContent!;
    expect(cell('cell-reflow320-new-submit')).toMatch(/Failed: not visible/);
    expect(cell('cell-reflow320-new-success')).toMatch(/Not run/);
    expect(cell('cell-reflow320-new-success')).not.toMatch(/Passed/);
    expect(cell('cell-reflow320-old-success')).toMatch(/Passed/);
    expect(screen.getByText(/Not supported: not run on either version/)).toBeTruthy();
    // Data-driven: one column group per profile in the run.
    expect(screen.getAllByRole('columnheader', { name: /^(Old|New)$/ })).toHaveLength(6);
  });

  test('rows describe steps in words from the flow', () => {
    render(<ResultsMatrix run={recorded(REGRESSION)} />);
    expect(screen.getByRole('rowheader', { name: /Use the "Place order" button/ })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: /Check that the "Order confirmed" heading appears/ })).toBeTruthy();
  });

  test('a profile id unknown to the web app still renders (data-driven)', () => {
    const run = recorded(BENIGN);
    const keyboard = { ...run.pairs[0]!, profileId: 'keyboard' as never, label: 'Keyboard only · real key traversal' };
    render(<ResultsMatrix run={{ ...run, pairs: [...run.pairs, keyboard] }} />);
    expect(screen.getByText('Keyboard only')).toBeTruthy();
  });
});

describe('FailureCard', () => {
  test('plain-English headline, user impact, verbatim error in the engineers fold, explanation with provenance', () => {
    const run = recorded(REGRESSION);
    render(<FailureCard run={run} pair={run.pairs[0]!} />);
    const region = screen.getByRole('region', { name: /Standard pointer/ });
    expect(within(region).getByText(/On the new version, the "Place order" button was on the page but stayed switched off \(disabled\)/)).toBeTruthy();
    expect(within(region).getByText(/stopped at step 9 of 10/)).toBeTruthy();
    expect(within(region).getByText(/On the old version, the same step worked\./)).toBeTruthy();
    expect(within(region).getByRole('heading', { name: 'What this means for users' })).toBeTruthy();
    expect(within(region).getByText('Observed regression', { exact: true })).toBeTruthy();
    expect(within(region).getByText('Saved AI output (recorded run)')).toBeTruthy();
    const fold = region.querySelector('details.engineers')!;
    expect(fold.hasAttribute('open')).toBe(false);
    expect(fold.querySelector('pre.raw-error')!.textContent).toBe('Found 1 button "Place order"; it stayed disabled for 8000 ms.');
  });

  test('a check with no finding says no explanation was prepared instead of faking one', () => {
    const run = recorded(BENIGN);
    const s = (failAt: string | null): StepObservation[] => run.pairs[0]!.candidate!.steps.map((st) =>
      st.stepId === failAt ? { ...st, status: 'failed', failure: { reason: 'target_missing', message: 'No button "Place order" was found within 8000 ms.' } } : st);
    const candidate: ExecutionAttempt = { ...run.pairs[0]!.candidate!, outcome: 'inconclusive', steps: s('submit') };
    const pair: ProfilePair = { ...run.pairs[0]!, candidate, comparison: 'inconclusive', comparisonNote: 'flow_compatibility' };
    render(<FailureCard run={{ ...run, pairs: [pair], findings: [] }} pair={pair} />);
    expect(screen.getByText('Needs a look')).toBeTruthy();
    expect(screen.getByText(/No explanation for this check/)).toBeTruthy();
    expect(screen.queryByText(/AI explanation/)).toBeNull();
    expect(screen.getByText(/real problem for users or a test that needs updating/)).toBeTruthy();
  });
});

describe('RunReport page order and decision', () => {
  test('the answer, who is affected, the problem, the decision, what wasn’t tested, then engineers; no "safe" wording', async () => {
    const run = recorded(REFLOW);
    const view = { run, reviews: [] };
    globalThis.fetch = (async (url: string) => new Response(JSON.stringify(url.includes('?all') ? { runs: [] } : view), { status: 200 })) as typeof fetch;
    render(<RunReport runId={run.id} navigate={() => undefined} />);
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('People on a small screen can’t finish “Complete checkout” on the next release.');
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 5)).toEqual([
      'Can you trust this result?', '1 “Place order” is missing from the screen', 'No clear result', 'What this didn’t test', '1 of 3 checks failed on the new version · 1 not supported',
    ]);
    expect(headings).toContain('Results by step');
    const who = screen.getByRole('table', { name: 'Who can do it, before and after' });
    const row = (name: RegExp) => within(who).getByRole('row', { name }).textContent;
    expect(row(/Very narrow screen/)).toMatch(/Can finish.*Can’t finish/);
    expect(row(/Clicking/)).toMatch(/Can finish.*Can finish/);
    expect(row(/400%/)).toMatch(/Not tested.*Not tested/); // recorded before zoom could run
    expect(screen.getByText('Stops people')).toBeTruthy();
    const reflow = screen.getByRole('region', { name: /Reflow emulation/ });
    expect(within(reflow).getByText('Observed regression', { exact: true })).toBeTruthy();
    expect(within(reflow).getByText('Emulation — not native browser zoom')).toBeTruthy();
    expect(within(screen.getByRole('region', { name: /^Standard pointer/ })).getByText('No detected regression', { exact: true })).toBeTruthy();
    expect(screen.getAllByText(/Not executed — unsupported/).length).toBeGreaterThan(0);
    expect(screen.getByRole('radio', { name: 'Fix before release' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Your decision' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/safe/i);
  });
});

describe('keyboard branch values', () => {
  test('cand-04 gets a build label, and an unsupported_action step reads Not supported in the matrix', async () => {
    const { buildLabel } = await import('../src/labels');
    expect(buildLabel('cand-04')).toBe('Candidate build 04');
    const run = recorded(BENIGN);
    const base = run.pairs[0]!;
    const cand = { ...base.candidate!, status: 'unsupported' as never, outcome: 'inconclusive' as const,
      steps: base.candidate!.steps.map((s, i) => (i >= 4 ? { ...s, status: 'not_executed' as const, failure: i === 4 ? { reason: 'unsupported_action' as never, message: 'raw' } : null } : s)) };
    const kb = { ...base, profileId: 'keyboard' as never, label: 'Keyboard only · real key traversal', candidate: cand, comparison: 'inconclusive' as const, comparisonNote: 'unsupported_action' };
    render(<ResultsMatrix run={{ ...run, pairs: [kb] }} />);
    expect(screen.getByTestId('cell-keyboard-new-name').textContent).toMatch(/Not supported/);
    expect(screen.getByTestId('cell-keyboard-new-name').textContent).not.toMatch(/Failed|Passed/);
    expect(screen.getByText('Not supported', { selector: '.check-tag' })).toBeTruthy();
  });
});

describe('AccessibilityTreeChanges (decision 0010)', () => {
  const TREE = '- banner:\n  - link "Demo Store"\n- main:\n  - list:\n    - listitem: Canvas Bag × 1\n  - button "Place order"';
  const withTrees = (cand: string): Run => {
    const run = structuredClone(recorded(BENIGN));
    const pair = run.pairs[0]!;
    const add = (a: ExecutionAttempt | null, snapshot: string) => {
      const s = a!.steps.find((x) => x.stepId === 'review-state')!;
      Object.assign(s, { accessibilityTree: { snapshot, truncated: false } });
    };
    add(pair.baseline, TREE);
    add(pair.candidate, cand);
    return run;
  };

  test('a lost name and a lost list are shown in plain words, with the caveat, never as pass or fail', () => {
    const cand = TREE.replace('link "Demo Store"', 'link').replace('  - list:\n    - listitem: Canvas Bag × 1', '  - text: Canvas Bag × 1');
    render(<AccessibilityTreeChanges run={withTrees(cand)} />);
    expect(screen.getByRole('heading', { name: 'What assistive technology is told' })).toBeTruthy();
    expect(screen.getByText(/what the new version tells assistive technology changed/)).toBeTruthy();
    expect(screen.getByText(/The link "Demo Store" no longer has a name/)).toBeTruthy();
    expect(screen.getByText(/A list was removed/)).toBeTruthy();
    expect(screen.getByText(/not a screen-reader test/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\baccessible\b|\bsafe\b|Passed|Failed/);
  });

  test('identical trees read "the same"; runs without trees show nothing', () => {
    render(<AccessibilityTreeChanges run={withTrees(TREE)} />);
    expect(screen.getByText(/what each version tells assistive technology is the same/)).toBeTruthy();
    cleanup();
    const { container } = render(<AccessibilityTreeChanges run={recorded(BENIGN)} />);
    expect(container.textContent).toBe('');
  });
});
