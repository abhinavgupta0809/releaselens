// @vitest-environment jsdom
// Test data only: a hand-written summary, not results.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import type { EvalSummary } from '../src/evals';
import { Evals } from '../src/pages/Evals';

afterEach(cleanup);
const i = (mean: number) => ({ mean, low: mean, high: mean });
const rule = (rate: number, at: number, hat: number) => ({ passRate: i(rate), passAt: { 5: i(at) }, passHat: { 5: i(hat) } });
const totals = { cells: 2, cellsAlwaysCorrect: 2, runs: 6, truePositive: 3, positives: 3, falsePositive: 0, negatives: 3, unstable: 0 };
const summary = (over: Partial<EvalSummary> = {}): EvalSummary => ({
  generatedAt: '2026-11-29T00:00:00Z', commit: 'abc1234', labelStatus: 'draft',
  detection: {
    source: 'x', profiles: ['standard', 'keyboard'], totals, earlier: { grid: [], totals },
    grid: [{ build: 'cand-09', app: 'Shop', label: 'Next release B', role: 'hidden', description: 'D', cells: [
      { profile: 'standard', expected: false, runs: 3, flagged: 0, correct: 3 }, { profile: 'keyboard', expected: true, runs: 3, flagged: 0, correct: 0 },
    ] }],
  },
  pixel: { source: 'x', threshold: 0.001, builds: [
    { build: 'cand-09', app: 'Shop', label: 'Next release B', role: 'hidden', hasProblem: true, maxDiff: 0, flagged: { 0: false, '0.001': false, '0.01': false }, releaselensFlagged: true },
    { build: 'cand-10', app: 'Shop', label: 'Next release C', role: 'harmless', hasProblem: false, maxDiff: 0.4, flagged: { 0: true, '0.001': true, '0.01': true }, releaselensFlagged: false },
  ] },
  models: { source: 'x', set: 's', tries: 5, cases: [{ id: 'c1', app: 'Shop', label: 'Next release A', profile: 'small_screen' }], results: [
    { model: 'm1', vendor: 'anthropic', label: 'Model One', ran: true, infraErrors: 1, score: {
      tries: [1, 2, 3, 4].map((repeat) => ({ caseId: 'c1', repeat, status: 'valid', why: [], pass: { primary: true } })).concat([{ caseId: 'c1', repeat: 5, status: 'invalid', why: ['too many observations'] as never[], pass: { primary: false } }]),
      cases: 1, incompleteCases: [], rules: { primary: rule(0.8, 1, 0), lenient_impact: rule(0.8, 1, 0), ignore_length: rule(1, 1, 1), post_hoc_uncertainty: rule(1, 1, 1) }, withheld: 1, withheldByUncertaintyRuleOnly: 1, meanCostUsd: 0.001, p50Ms: 9000, over60s: 0,
    } },
    { model: 'm2', vendor: 'openai', label: 'Model Two', ran: false, infraErrors: 0, score: null },
  ] },
  judge: null, previousHaiku: { source: 'x', date: '2026-11-24', cases: 5, tries: 3, passAt3: 5, passHat3: 1 }, pilot: null, ...over,
});

describe('Evals page', () => {
  test('without a published summary it says so and shows no number', () => {
    render(<Evals summary={null} />);
    expect(screen.getByText(/No published results yet/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/%/);
  });

  test('a missed problem reads Missed, and a correct quiet cell does not read as a catch', () => {
    render(<Evals summary={summary()} />);
    expect(screen.getByText('Missed')).toBeTruthy();
    expect(screen.getByText('Quiet, as it should be')).toBeTruthy();
    expect(screen.queryByText('Caught')).toBeNull();
  });

  test('pass^k leads, a failed try opens its reason, and a model that was not run shows no score', () => {
    render(<Evals summary={summary()} />);
    const one = screen.getByRole('article', { name: 'Model One' });
    expect(within(one).getByText(/right all 5 times \(pass/).textContent).toMatch(/^0%/);
    expect(within(one).getByText(/right at least once/).textContent).toMatch(/^100%/);
    expect(within(one).getAllByRole('img')).toHaveLength(4);
    fireEvent.click(within(one).getByRole('button', { name: /try 5: failed/ }));
    expect(within(one).getByText('too many observations')).toBeTruthy();
    expect(within(one).getByText(/withheld from the user/)).toBeTruthy();
    expect(screen.getByText(/Not run: no API key/)).toBeTruthy();
    expect(within(one).getByText(/Worked out after seeing the results/)).toBeTruthy();
  });

  test('judge numbers without human labels are marked not validated; the pilot panel claims nothing', () => {
    const { rerender } = render(<Evals summary={summary()} />);
    expect(screen.getByText('Pilot not run yet. Nothing is claimed here until it is.')).toBeTruthy();
    rerender(<Evals summary={summary({ judge: { model: 'j', controls: 9, controlsFailed: 9, humanLabels: 0, humanAgreement: null, validated: false, byModel: [] } })} />);
    expect(screen.getByText('Not validated')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/safe to release/i);
  });
});
