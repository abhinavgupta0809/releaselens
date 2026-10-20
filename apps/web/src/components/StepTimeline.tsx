import type { ExecutionAttempt, StepObservation } from '@releaselens/contracts';
import { buildLabel, OUTCOME_LABEL } from '../labels';

function statusText(step: StepObservation): string {
  if (step.status === 'passed') return 'Passed';
  if (step.status === 'failed') return `Failed — ${step.failure?.reason.replace(/_/g, ' ') ?? 'unknown reason'}`;
  return step.failure?.reason === 'cancelled' ? 'Not executed (cancelled)' : 'Not executed';
}

export function StepTimeline({ attempt }: { attempt: ExecutionAttempt }) {
  return (
    <section className="timeline" aria-label={`${buildLabel(attempt.buildId)} step timeline`}>
      <h4>
        {buildLabel(attempt.buildId)} · <span className={`outcome outcome-${attempt.outcome}`}>{OUTCOME_LABEL[attempt.outcome]}</span>
      </h4>
      {attempt.error && <p className="note">Runner error: {attempt.error.message}</p>}
      <ol>
        {attempt.steps.map((step) => (
          <li key={step.stepId} id={`step-${attempt.side}-${step.stepId}`} className={`step step-${step.status}`}>
            <span id={`obs-${attempt.id}-${step.stepId}`} className="step-id">{step.stepId}</span>
            <span className="step-type">{step.stepType}</span>
            <span className="step-status">{statusText(step)}</span>
            {step.failure && step.status === 'failed' && <p className="step-message">{step.failure.message}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
