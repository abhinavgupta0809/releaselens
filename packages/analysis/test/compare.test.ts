import type { ExecutionAttempt, StepObservation } from '@releaselens/contracts';
import { describe, expect, test } from 'vitest';
import { classifyPair } from '../src/index';

const steps = (failedAt: string | null): StepObservation[] =>
  ['open', 'submit', 'success'].map((stepId) => ({
    stepId, stepType: 'activate', startedAt: null, durationMs: null, url: null, targetFacts: null, artifactIds: [],
    status: failedAt === stepId ? 'failed' : failedAt && stepId === 'success' ? 'not_executed' : 'passed',
    failure: failedAt === stepId ? { reason: 'target_disabled', message: 'm' } : null,
  }));

const attempt = (
  outcome: ExecutionAttempt['outcome'],
  opts: { status?: ExecutionAttempt['status']; failedAt?: string; before?: string; after?: string } = {},
): ExecutionAttempt => ({
  id: 'a', side: 'baseline', buildId: 'baseline', origin: 'o', startedAt: 't', finishedAt: 't', fixtureSessionId: 's',
  status: opts.status ?? 'finished', outcome,
  observedBuildBefore: opts.before ?? 'b', observedBuildAfter: opts.after ?? opts.before ?? 'b',
  measurements: null, steps: steps(opts.failedAt ?? (outcome === 'blocked' ? 'submit' : null)), error: null,
});

describe('classifyPair', () => {
  test.each([
    ['baseline infrastructure error', attempt('inconclusive', { status: 'infrastructure_error' }), attempt('completed'), 'inconclusive', 'infrastructure'],
    ['candidate infrastructure error', attempt('completed'), attempt('inconclusive', { status: 'infrastructure_error' }), 'inconclusive', 'infrastructure'],
    ['candidate cancelled', attempt('completed'), attempt('inconclusive', { status: 'cancelled' }), 'inconclusive', 'infrastructure'],
    ['build changed during candidate run', attempt('completed'), attempt('blocked', { before: 'cand-02', after: 'cand-01' }), 'inconclusive', 'deployment_changed'],
    ['baseline completes, candidate blocked', attempt('completed'), attempt('blocked'), 'observed_regression', null],
    ['both complete', attempt('completed'), attempt('completed'), 'no_detected_regression', null],
    ['both blocked at the same step', attempt('blocked'), attempt('blocked'), 'preexisting_failure', null],
    ['baseline blocked, candidate completes', attempt('blocked'), attempt('completed'), 'improvement', null],
    ['candidate flow compatibility problem', attempt('completed'), attempt('inconclusive'), 'inconclusive', 'flow_compatibility'],
    ['candidate step unsupported by the profile', attempt('completed'), attempt('inconclusive', { status: 'unsupported' }), 'inconclusive', 'unsupported_action'],
    ['baseline step unsupported by the profile', attempt('inconclusive', { status: 'unsupported' }), attempt('inconclusive', { status: 'unsupported' }), 'inconclusive', 'unsupported_action'],
    ['both blocked at different steps', attempt('blocked', { failedAt: 'open' }), attempt('blocked', { failedAt: 'submit' }), 'inconclusive', 'unclassified'],
  ] as const)('%s', (_name, baseline, candidate, comparison, note) => {
    expect(classifyPair(baseline, candidate)).toEqual({ comparison, note });
  });
});
