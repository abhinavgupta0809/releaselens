import type { ExecutionAttempt, ProfilePair, Run, StepObservation } from '@releaselens/contracts';
import { describe, expect, test } from 'vitest';
import { buildEvidenceBundle, deterministicExplainer } from '../src/index';

const steps = (failAt: string | null): StepObservation[] =>
  ['open', 'submit', 'success'].map((stepId, i, all) => {
    const failIndex = failAt ? all.indexOf(failAt) : -1;
    return {
      stepId, stepType: 'activate', startedAt: null, durationMs: 1, url: null, targetFacts: null, artifactIds: [],
      status: failIndex === -1 || i < failIndex ? 'passed' : i === failIndex ? 'failed' : 'not_executed',
      failure: i === failIndex ? { reason: 'action_timeout', message: 'Found 1 visible, enabled button "Place order", but the action did not complete within 8000 ms.' } : null,
    };
  });
const attempt = (side: 'baseline' | 'candidate', failAt: string | null): ExecutionAttempt => ({
  id: `att_${side}`, side, buildId: side === 'baseline' ? 'baseline' : 'cand-02', origin: 'o', status: 'finished',
  outcome: failAt ? 'blocked' : 'completed', startedAt: 't', finishedAt: 't', fixtureSessionId: 's',
  observedBuildBefore: 'x', observedBuildAfter: 'x', measurements: null, steps: steps(failAt), error: null,
});

async function summaryFor(baselineFailAt: string | null) {
  const pair: ProfilePair = {
    profileId: 'standard', verification: 'verified', label: 'Standard', baseline: attempt('baseline', baselineFailAt),
    candidate: attempt('candidate', 'submit'), comparison: baselineFailAt ? 'preexisting_failure' : 'observed_regression', comparisonNote: null,
  };
  const run = { artifacts: [], request: { flowHash: 'h' } } as unknown as Run;
  const bundle = buildEvidenceBundle(run, pair, 'submit', 'task');
  const e = await deterministicExplainer({ run, pair, finding: { id: 'f', stepId: 'submit', evidenceIds: [] }, bundle, readImage: async () => Buffer.alloc(0) });
  return e.summary!;
}

describe('deterministic summary states only recorded facts', () => {
  test('observed regression: baseline completed the step and passed its final check', async () => {
    const s = await summaryFor(null);
    expect(s).toContain('The baseline completed the same step');
    expect(s).toContain('passed its final check "success"');
  });

  test('pre-existing failure: the baseline also failed, and no final check is claimed', async () => {
    const s = await summaryFor('submit');
    expect(s).not.toContain('The baseline completed the same step');
    expect(s).not.toContain('passed its final check');
    expect(s).toContain('The baseline also failed this step');
    expect(s).toContain('[obs:att_baseline:submit]');
  });
});

describe('keyboard evidence reaches the observation text (EV-03)', () => {
  test('a keyboard step lists its Tab stops, whether the target was reached, and what the key press did', async () => {
    const { buildEvidenceBundle } = await import('../src/index');
    const { pair: base, run: baseRun } = await import('./fixtures');
    const kbStep = {
      ...base.candidate!.steps[0]!,
      failure: { reason: 'not_keyboard_activatable' as const, message: 'button "Place order" received focus, but pressing Enter had no observable effect.' },
      keyboard: {
        direction: 'forward' as const, maxPresses: 40, reachedTarget: true, stoppedBy: 'reached' as const, activationKey: 'Enter' as const, activationEffect: 'none' as const,
        focusSequence: [
          { key: 'Tab' as const, role: 'link', name: 'Demo Store', hasFocus: true, isTarget: false },
          { key: 'Tab' as const, role: 'button', name: 'Place order', hasFocus: true, isTarget: true },
        ],
      },
    };
    const kbPair = { ...base, profileId: 'keyboard' as const, candidate: { ...base.candidate!, steps: [kbStep] } };
    const runWithArtifacts = { ...baseRun, artifacts: [] } as typeof baseRun;
    const b = buildEvidenceBundle(runWithArtifacts, kbPair, 'submit', 'Buy one item');
    const text = b.items.find((i) => i.side === 'candidate' && i.stepId === 'submit')!.text;
    expect(text).toContain('keyboard: 2 Tab presses, reached the target');
    expect(text).toContain('1. link "Demo Store"; 2. button "Place order" (target)');
    expect(text).toContain('pressed Enter: no observable effect');
  });
});
