// @vitest-environment jsdom
// Hand-written data and recorded runs only, not results.
import type { Run } from '@releaselens/contracts';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { factsOf, repeatsOf, stepRows, stepState } from '../src/details';
import { type EvalSummary, publishedSummary, type UnseenCell, unseenOf } from '../src/evals';
import { EvalSet, type EvalSetFile } from '../src/pages/EvalSet';
import { exactInterval } from '../src/stats';
import { keyFor } from '../src/trust';

afterEach(cleanup);
const recorded = (id: string): Run => JSON.parse(readFileSync(resolve(__dirname, `../../../fixtures/recorded-runs/${id}/manifest.json`), 'utf8')) as Run;

describe('intervals', () => {
  test('match known exact values, and never claim certainty from a few cases', () => {
    expect(exactInterval(11, 11).low).toBeCloseTo(0.7151, 3);
    expect(exactInterval(3, 3).low).toBeCloseTo(0.2924, 3);
    expect(exactInterval(0, 74).high).toBeCloseTo(0.0486, 3);
    expect(exactInterval(5, 10).low).toBeCloseTo(0.1871, 3);
    expect(exactInterval(5, 10).high).toBeCloseTo(0.8129, 3);
    expect(exactInterval(0, 0)).toEqual({ low: 0, high: 1 });
  });
});

describe('what the browser recorded', () => {
  const run = recorded('run_mvhcpu0d_eef169'); // Place order hidden on a narrow screen
  const pair = run.pairs.find((p) => p.profileId === 'reflow320')!;
  test('both sides of the failing step, from the record', () => {
    const fact = (what: string) => factsOf(run, pair).find((f) => f.what === what)!;
    expect(fact('Steps finished')).toMatchObject({ old: '10 of 10', next: '8 of 10', differs: true });
    expect(fact('The control').next).toMatch(/not visible \(1 hidden, 0 visible\)/);
    expect(fact('Its size and place').next).toBe('Nothing to measure');
  });
  test('a step that never ran is not reported as passed', () => {
    const last = stepRows(run, pair).at(-1)!;
    expect(stepState(last.next)).toBe('Not reached');
    expect(stepState(last.old)).not.toBe('Not reached');
  });
});

describe('same answer twice', () => {
  const base = recorded('run_mvhcpu0d_eef169');
  const live = (id: string, over: Partial<Run> = {}): Run => ({ ...structuredClone(base), id, source: 'live', ...over });
  test('counts only other finished live runs of the same release and test', () => {
    const other = live('run_b');
    expect(repeatsOf(live('run_a'), [live('run_a'), other, live('run_c', { source: 'recorded' }), live('run_d', { status: 'running' })])).toMatchObject({ runs: 1, agree: 1, differing: [] });
  });
  test('names the check that changed its answer', () => {
    const other = live('run_b');
    other.pairs.find((p) => p.profileId === 'reflow320')!.comparison = 'no_detected_regression';
    expect(repeatsOf(live('run_a'), [other])).toEqual({ runs: 1, agree: 0, differing: [{ profileId: 'reflow320', same: 0, of: 1 }] });
  });
});

const cell = (over: Partial<UnseenCell>): UnseenCell => ({ profile: 'keyboard', expected: true, second: true, agreed: true, runs: [{ comparison: 'observed_regression', note: null, step: 'submit', reason: 'target_hidden' }], verdict: 'right', ...over });
const unseen = {
  source: 'x', lockedCommit: 'abc1234', releasesSha: 'a', labelsSha: 'b', secondSha: 'c', ranAt: '2026-12-01T00:00:00Z', profiles: ['keyboard'], agreement: { same: 3, of: 4 }, repeats: 1,
  rows: [
    { id: 'u01', app: 'shop', summary: 'S1', why: 'W1', shot: null, cells: [cell({})] },
    { id: 'u02', app: 'shop', summary: 'S2', why: 'W2', shot: null, cells: [cell({ verdict: 'missed', runs: [{ comparison: 'no_detected_regression', note: null, step: null, reason: null }] })] },
    { id: 'u03', app: 'shop', summary: 'S3', why: 'W3', shot: null, cells: [cell({ expected: false, second: false, verdict: 'unclear' })] },
    { id: 'u04', app: 'shop', summary: 'S4', why: 'W4', shot: null, cells: [cell({ expected: false, second: true, agreed: false, verdict: 'false_alarm' })] },
  ],
};
const summary = { detection: { profiles: [], grid: [], totals: {} }, labelStatus: 'draft', unseen } as unknown as EvalSummary;
const file: EvalSetFile = { files: [{ what: 'W', path: 'eval/x.json', sha256: 'f'.repeat(64) }], labelStatus: 'draft', cases: [] };

describe('the unseen set', () => {
  test('counts each check once, leaves disputed ones out, and never counts unclear as right', () => {
    expect(unseenOf(summary)).toMatchObject({ broken: 2, caught: 1, missed: 1, fine: 1, falseAlarms: 0, unclear: 1, unclearFine: 1, disputed: 1, releases: 4 });
    expect(unseenOf(null)).toBeNull();
  });
  test('wrong ones can be found, and a disputed check shows as not scored', () => {
    render(<EvalSet summary={summary} file={file} navigate={() => undefined} />);
    expect(screen.getByText(/2 of the unseen checks came out wrong or unclear/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Wrong or unclear' }));
    expect(screen.queryByText('S1')).toBeNull();
    expect(screen.getByText('S2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Labellers disagreed' }));
    expect(within(screen.getByText('S4').closest('details')!).getByText('Not scored')).toBeTruthy();
    expect(document.body.textContent).toContain('wasn’t perfectly blind');
    expect(document.body.textContent).not.toMatch(/safe/i);
  });
});

test('the answer key is only known for our own published releases', () => {
  expect(keyFor(publishedSummary, 'cand-08')).toMatchObject({ small_screen: true, standard: false });
  expect(keyFor(publishedSummary, 'cand-02')).toBeNull();
});
