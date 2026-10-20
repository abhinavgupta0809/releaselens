import type { StepObservation } from '@releaselens/contracts';
import type { EvidenceBundle } from './evidence';

const cite = (ids: string[]) => (ids.length ? ` [${ids.join(', ')}]` : '');

/**
 * A fact-only summary built from execution records. Every sentence cites the
 * evidence it restates. It makes no causal claim about code.
 */
export function deterministicSummary(bundle: EvidenceBundle, failure: StepObservation): string {
  const find = (side: 'baseline' | 'candidate', stepId: string, kind: 'observation' | 'screenshot') =>
    bundle.items.filter((i) => i.side === side && i.stepId === stepId && i.kind === kind).map((i) => i.id);
  const step = bundle.failedStepId;
  const finalBaseline = bundle.items.filter((i) => i.side === 'baseline' && i.kind === 'observation' && i.stepId !== step);
  const finalCandidate = bundle.items.filter((i) => i.side === 'candidate' && i.kind === 'observation' && i.stepId !== step);

  const sentences = [
    `Under ${bundle.profileLabel}, the candidate did not complete step "${step}": ${failure.failure?.message ?? 'the step failed.'}${cite(find('candidate', step, 'observation'))}`,
    `The baseline completed the same step${cite(find('baseline', step, 'observation'))}` +
      (finalBaseline.length ? ` and passed its final check "${finalBaseline[0]!.stepId}"${cite(finalBaseline.map((i) => i.id))}.` : '.'),
  ];
  if (finalCandidate.length) {
    sentences.push(`Candidate steps after "${step}" were not executed, so they are neither passed nor failed${cite(finalCandidate.map((i) => i.id))}.`);
  }
  const candShots = find('candidate', step, 'screenshot');
  const baseShots = find('baseline', step, 'screenshot');
  if (candShots.length) sentences.push(`Candidate screenshots for this step${cite(candShots)}.`);
  if (baseShots.length) sentences.push(`Baseline screenshots for the same step${cite(baseShots)}.`);
  return sentences.join(' ');
}
