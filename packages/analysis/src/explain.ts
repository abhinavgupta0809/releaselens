import type { Explanation, Finding, ProfilePair, Run } from '@releaselens/contracts';
import { deterministicSummary } from './deterministic';
import type { EvidenceBundle } from './evidence';

export type ExplainInput = {
  run: Run;
  pair: ProfilePair;
  finding: Pick<Finding, 'id' | 'stepId' | 'evidenceIds'>;
  bundle: EvidenceBundle;
  readImage: (id: string) => Promise<Buffer>;
};

export type Explainer = (input: ExplainInput) => Promise<Explanation>;

const blank = (): Omit<Explanation, 'provenance' | 'status'> => ({
  summary: null, analysis: null, model: null, promptVersion: null, unavailableReason: null, validationErrors: [],
  createdAt: new Date().toISOString(),
});

/** Used when no model is configured: a labelled, evidence-citing fact summary, never presented as AI. */
export const deterministicExplainer: Explainer = async ({ pair, finding, bundle }) => {
  const failure = pair.candidate!.steps.find((s) => s.stepId === finding.stepId)!;
  return {
    ...blank(),
    provenance: 'deterministic',
    status: 'unavailable',
    unavailableReason: 'not_configured',
    summary: deterministicSummary(bundle, failure),
  };
};

export const unavailableExplanation = (reason: string): Explanation => ({
  ...blank(),
  provenance: 'unavailable',
  status: 'unavailable',
  unavailableReason: reason,
});
