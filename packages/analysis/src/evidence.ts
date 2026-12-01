import type {
  ArtifactRef, CaptureStage, ExecutionAttempt, KeyboardEvidence, ProfilePair, Run, Side, StepObservation, TaskOutcome,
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

const MAX_STOPS_SHOWN = 12;

/** The Tab traversal as recorded (decision 0007): every stop's role and name, whether the target was reached, the key's effect. */
function describeKeyboard(k: KeyboardEvidence): string {
  const key = k.direction === 'forward' ? 'Tab' : 'Shift+Tab';
  const shown = k.focusSequence.slice(-MAX_STOPS_SHOWN);
  const skipped = k.focusSequence.length - shown.length;
  const stops = shown.map((stop, n) => {
    const what = stop.hasFocus ? `${stop.role ?? 'element'}${stop.name ? ` "${stop.name}"` : ''}` : 'no element focused';
    return `${skipped + n + 1}. ${what}${stop.isTarget ? ' (target)' : ''}`;
  }).join('; ');
  const reach = k.reachedTarget
    ? 'reached the target'
    : k.stoppedBy === 'cycle' ? 'focus returned to its first stop without reaching the target' : `the ${k.maxPresses}-press budget ran out without reaching the target`;
  const effect = k.activationKey
    ? ` · pressed ${k.activationKey}: ${k.activationEffect === 'none' ? 'no observable effect' : (k.activationEffect ?? 'not recorded').replace('_', ' ')}`
    : '';
  return ` · keyboard: ${k.focusSequence.length} ${key} presses, ${reach}; stops: ${skipped ? `(${skipped} earlier not shown) ` : ''}${stops}${effect}`;
}

function describeObservation(side: Side, step: StepObservation): string {
  const slide = step.pointerCancellation
    ? ` · pointer slide-off: pressed at (${step.pointerCancellation.pressedAt.x}, ${step.pointerCancellation.pressedAt.y}), released off the control at (${step.pointerCancellation.releasedAt.x}, ${step.pointerCancellation.releasedAt.y}); effect: ${step.pointerCancellation.effect.replace('_', ' ')}${step.pointerCancellation.actedOn ? ` (${step.pointerCancellation.actedOn === 'press' ? 'before release' : 'on the release outside the control'})` : ''}`
    : '';
  const base = `${side} · step "${step.stepId}" (${step.stepType}) · ${step.status.replace('_', ' ')}${step.keyboard ? describeKeyboard(step.keyboard) : ''}${slide}${step.doublePress ? ` · pressed twice quickly: ${step.doublePress.sent === 0 ? 'no request was sent' : `${step.doublePress.method} ${step.doublePress.path} was sent ${step.doublePress.sent === 1 ? 'once' : `${step.doublePress.sent} times`}`}` : ''}`;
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
