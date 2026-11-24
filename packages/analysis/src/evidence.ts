import type {
  ArtifactRef, CaptureStage, ExecutionAttempt, ProfilePair, Run, Side, StepObservation, TaskOutcome,
} from '@releaselens/contracts';

export type EvidenceItem = {
  id: string;
  kind: 'observation' | 'screenshot';
  side: Side;
  /** Set on observations: the recorded step status, so checks need not parse `text`. */
  status?: StepObservation['status'];
  stepId: string;
  text: string;
};

export type EvidenceBundle = {
  task: string;
  profileLabel: string;
  baselineOutcome: TaskOutcome;
  candidateOutcome: TaskOutcome;
  failedStepId: string;
  items: EvidenceItem[];
  imageIds: string[];
};

export const observationId = (attempt: ExecutionAttempt, stepId: string) => `obs:${attempt.id}:${stepId}`;

function describeObservation(side: Side, step: StepObservation): string {
  const base = `${side} · step "${step.stepId}" (${step.stepType}) · ${step.status.replace('_', ' ')}`;
  if (!step.failure) return base;
  const facts = step.targetFacts
    ? ` · matches visible=${step.targetFacts.matchCount}, hidden=${step.targetFacts.hiddenMatchCount}, visible=${step.targetFacts.visible}, enabled=${step.targetFacts.enabled}`
    : '';
  return `${base} · ${step.failure.reason}: ${step.failure.message}${facts}`;
}

function screenshot(artifacts: ArtifactRef[], attempt: ExecutionAttempt, stepId: string, stage: CaptureStage, profileLabel: string): EvidenceItem | null {
  const step = attempt.steps.find((s) => s.stepId === stepId);
  const ref = artifacts.find((a) => step?.artifactIds.includes(a.id) && a.stage === stage);
  if (!ref) return null;
  return {
    id: ref.id,
    kind: 'screenshot',
    side: attempt.side,
    stepId,
    text: `${attempt.side} viewport screenshot, stage "${stage}" of step "${stepId}", ${ref.width}×${ref.height}px, ${profileLabel}`,
  };
}

/**
 * Evidence for one failed candidate step, aligned by step ID: candidate
 * before/failure shots and the baseline's before/after of the same step.
 * A later baseline success screen is never paired with the failed step.
 */
export function buildEvidenceBundle(run: Run, pair: ProfilePair, stepId: string, task: string): EvidenceBundle {
  const baseline = pair.baseline!;
  const candidate = pair.candidate!;
  const items: EvidenceItem[] = [];
  const observe = (attempt: ExecutionAttempt, id: string) => {
    const step = attempt.steps.find((s) => s.stepId === id);
    if (step) items.push({ id: observationId(attempt, id), kind: 'observation', side: attempt.side, status: step.status, stepId: id, text: describeObservation(attempt.side, step) });
  };

  observe(candidate, stepId);
  observe(baseline, stepId);
  const finalStep = baseline.steps.at(-1)!.stepId;
  if (finalStep !== stepId) {
    observe(baseline, finalStep);
    observe(candidate, finalStep);
  }

  const shots = [
    screenshot(run.artifacts, candidate, stepId, 'before', pair.label),
    screenshot(run.artifacts, candidate, stepId, 'failure', pair.label),
    screenshot(run.artifacts, baseline, stepId, 'before', pair.label),
    screenshot(run.artifacts, baseline, stepId, 'after', pair.label),
  ].filter((s): s is EvidenceItem => s !== null);
  items.push(...shots);

  return {
    task,
    profileLabel: pair.label,
    baselineOutcome: baseline.outcome,
    candidateOutcome: candidate.outcome,
    failedStepId: stepId,
    items,
    imageIds: shots.map((s) => s.id),
  };
}
