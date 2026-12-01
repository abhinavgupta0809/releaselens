// @vitest-environment jsdom
// Test data only.
import type { Explanation, Run } from '@releaselens/contracts';
import { cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { HowTested } from '../src/components/HowTested';
import type { EvalSummary } from '../src/evals';
import { buildReplay } from '../src/replay';
import { checkerRules, trackRecord } from '../src/trust';

afterEach(cleanup);
const run = (): Run => JSON.parse(readFileSync(resolve(__dirname, '../../../fixtures/recorded-runs/run_mvhcpu0d_eef169/manifest.json'), 'utf8')); // cand-03, hidden at reflow320
const ex = (over: Partial<Explanation>): Explanation => ({ provenance: 'live_ai', status: 'complete', summary: null, analysis: null, model: 'm', promptVersion: 'p', unavailableReason: null, validationErrors: [], createdAt: 'x', ...over });

describe('checker rules', () => {
  test('an accepted answer passes every rule; with no AI answer there is nothing to check', () => {
    expect(checkerRules(ex({}))!.every((r) => r.state === 'ok')).toBe(true);
    expect(checkerRules(ex({ provenance: 'deterministic', status: 'unavailable' }))).toBeNull();
    expect(checkerRules(ex({ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'provider_error' }))).toBeNull();
  });
  test('a withheld answer names the rule that failed; a format failure leaves the rest not reached', () => {
    const cause = checkerRules(ex({ provenance: 'unavailable', status: 'invalid', validationErrors: ['claim: code_cause in uncertainties'] }))!;
    expect(cause.filter((r) => r.state === 'failed').map((r) => r.name)).toEqual(['Doesn’t guess the code cause']);
    const format = checkerRules(ex({ provenance: 'unavailable', status: 'invalid', validationErrors: ['schema: findings.0.observations: Too big'] }))!;
    expect(format.map((r) => r.state)).toEqual(['failed', 'not_checked', 'not_checked', 'not_checked', 'not_checked', 'not_checked']);
  });
  test('every error the validator can produce belongs to a rule', () => {
    for (const e of ['schema: x: y', 'Cited evidence ID O9 is not in the supplied bundle.', 'stepId a does not match the finding step b.', 'profileId a does not match the tested profile b.',
      'suggestedCause must be null: no code evidence was supplied.', 'proposedImpact "none" contradicts the recorded blocked candidate outcome.', 'The model returned no finding.',
      ...['release_verdict', 'conformance', 'assistive_tech', 'code_cause', 'unexecuted_passed'].map((c) => `claim: ${c} in summary`)]) {
      expect(checkerRules(ex({ provenance: 'unavailable', status: 'invalid', validationErrors: [e] }))!.some((r) => r.state === 'failed'), e).toBe(true);
    }
  });
});

describe('track record', () => {
  const cell = (expected: boolean, flagged: number) => ({ profile: 'keyboard', expected, runs: 3, flagged, correct: 3 });
  const s = { detection: { profiles: ['keyboard'], grid: [{ build: 'cand-09', cells: [cell(true, 2)] }, { build: 'cand-10', cells: [cell(false, 1)] }] },
    models: { cases: [{ id: 'c1', profile: 'keyboard' }, { id: 'c2', profile: 'standard' }], results: [{ model: 'm', score: { tries: [{ caseId: 'c1', pass: { primary: true } }, { caseId: 'c1', pass: { primary: false } }, { caseId: 'c2', pass: { primary: true } }] } }] } } as unknown as EvalSummary;
  test('counts each release once, misses, false alarms and AI tries for this kind of check only, and says when this release was in the set', () => {
    expect(trackRecord(s, 'keyboard', 'cand-09', 'm')).toEqual({ caught: 0, broken: 1, falseAlarms: 1, fine: 1, aiRight: 1, aiTries: 2, aiModel: 'm', inSet: true });
    expect(trackRecord(s, 'keyboard', null, 'm')!.inSet).toBe(false);
    expect(trackRecord(s, 'reflow320', null, 'm')).toBeNull();
    expect(trackRecord(null, 'keyboard', null, 'm')).toBeNull();
  });
});

describe('the problem is drawn from recorded positions only', () => {
  const pairOf = (r: Run) => r.pairs.find((p) => p.profileId === 'reflow320')!;
  test('a hidden control gets a dashed "missing" mark at the other version’s recorded position', () => {
    const r = run();
    const box = { x: 20, y: 30, width: 100, height: 40 };
    pairOf(r).baseline!.steps.find((x) => x.stepId === 'submit')!.targetBox = box;
    const frame = buildReplay(r, pairOf(r)).frames.find((f) => f.stepId === 'submit')!;
    expect(frame.baseline.mark).toMatchObject({ tone: 'tap', ...box });
    expect(frame.candidate.mark).toMatchObject({ tone: 'ghost', ...box });
  });
  test('without a recorded position nothing is drawn', () => {
    const r = run();
    const frame = buildReplay(r, pairOf(r)).frames.find((f) => f.stepId === 'submit')!;
    expect([frame.baseline.mark, frame.candidate.mark]).toEqual([null, null]);
  });
});

test('the chain says the browser, not the AI, did the testing', () => {
  const r = run();
  const pair = r.pairs.find((p) => p.profileId === 'reflow320')!;
  render(<HowTested run={r} pair={pair} finding={r.findings[0]} />);
  expect(screen.getByText(/A real browser tried both/)).toBeTruthy();
  expect(screen.getByText(/It can’t change the result/)).toBeTruthy();
  expect(screen.getByText(/6 of 6 rules passed/)).toBeTruthy();
});
