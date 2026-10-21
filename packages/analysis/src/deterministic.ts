import type { ProfilePair } from '@releaselens/contracts';
import type { EvidenceBundle } from './evidence';

const cite = (ids: string[]) => (ids.length ? ` [${ids.join(', ')}]` : '');

/**
 * A fact-only summary built from execution records. Every sentence restates a
 * recorded step status and cites it. It makes no causal claim about code.
 */
export function deterministicSummary(bundle: EvidenceBundle, pair: ProfilePair): string {
  const step = bundle.failedStepId;
  const ids = (side: 'baseline' | 'candidate', stepId: string, kind: 'observation' | 'screenshot') =>
    bundle.items.filter((i) => i.side === side && i.stepId === stepId && i.kind === kind).map((i) => i.id);
  const recorded = (side: 'baseline' | 'candidate', stepId: string) => pair[side]?.steps.find((s) => s.stepId === stepId);

  const candidateStep = recorded('candidate', step);
  const baselineStep = recorded('baseline', step);
  const finalStepId = pair.baseline?.steps.at(-1)?.stepId;

  const sentences = [
    `Under ${bundle.profileLabel}, the candidate did not complete step "${step}": ${candidateStep?.failure?.message ?? 'the step failed.'}${cite(ids('candidate', step, 'observation'))}`,
  ];
  if (baselineStep?.status === 'passed') {
    const finalPassed = finalStepId && finalStepId !== step && recorded('baseline', finalStepId)?.status === 'passed';
    sentences.push(
      `The baseline completed the same step${cite(ids('baseline', step, 'observation'))}` +
        (finalPassed ? ` and passed its final check "${finalStepId}"${cite(ids('baseline', finalStepId, 'observation'))}.` : '.'),
    );
  } else if (baselineStep?.status === 'failed') {
    sentences.push(`The baseline also failed this step: ${baselineStep.failure?.message ?? 'the step failed.'}${cite(ids('baseline', step, 'observation'))}`);
  } else {
    sentences.push(`The baseline did not execute this step${cite(ids('baseline', step, 'observation'))}.`);
  }
  if (finalStepId && finalStepId !== step && recorded('candidate', finalStepId)?.status === 'not_executed') {
    sentences.push(`Candidate steps after "${step}" were not executed, so they are neither passed nor failed${cite(ids('candidate', finalStepId, 'observation'))}.`);
  }
  const candShots = ids('candidate', step, 'screenshot');
  const baseShots = ids('baseline', step, 'screenshot');
  if (candShots.length) sentences.push(`Candidate screenshots for this step${cite(candShots)}.`);
  if (baseShots.length) sentences.push(`Baseline screenshots for the same step${cite(baseShots)}.`);
  return sentences.join(' ');
}
