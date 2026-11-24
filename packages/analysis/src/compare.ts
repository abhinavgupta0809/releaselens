import type { ComparisonStatus, ExecutionAttempt } from '@releaselens/contracts';

export type PairClassification = { comparison: ComparisonStatus; note: string | null };

const failedStep = (a: ExecutionAttempt) => a.steps.find((s) => s.status === 'failed')?.stepId ?? null;
const unreliable = (a: ExecutionAttempt) => a.status === 'infrastructure_error' || a.status === 'cancelled';
const buildChanged = (a: ExecutionAttempt) => a.observedBuildBefore !== a.observedBuildAfter;

// Deterministic comparison rules (BUILD_PLAN §9.4, Phase 0 subset).
// Model output never feeds into this.
export function classifyPair(baseline: ExecutionAttempt, candidate: ExecutionAttempt): PairClassification {
  if (unreliable(baseline) || unreliable(candidate)) return { comparison: 'inconclusive', note: 'infrastructure' };
  if (buildChanged(baseline) || buildChanged(candidate)) return { comparison: 'inconclusive', note: 'deployment_changed' };

  const b = baseline.outcome;
  const c = candidate.outcome;
  if (b === 'completed' && c === 'blocked') return { comparison: 'observed_regression', note: null };
  if (b === 'completed' && c === 'completed') return { comparison: 'no_detected_regression', note: null };
  if (b === 'blocked' && c === 'blocked' && failedStep(baseline) === failedStep(candidate)) {
    return { comparison: 'preexisting_failure', note: null };
  }
  if (b === 'blocked' && c === 'completed') return { comparison: 'improvement', note: null };
  // A step with no keyboard semantics (decision 0007) is unsupported, not a missing or ambiguous target.
  if (baseline.status === 'unsupported' || candidate.status === 'unsupported') {
    return { comparison: 'inconclusive', note: 'unsupported_action' };
  }
  if (b === 'inconclusive' || c === 'inconclusive') return { comparison: 'inconclusive', note: 'flow_compatibility' };
  return { comparison: 'inconclusive', note: 'unclassified' };
}
