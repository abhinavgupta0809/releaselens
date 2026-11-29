import { checkState, describeStepPlainly, isUnsupportedStep, type AnyFailureReason } from '@releaselens/analysis/plain-english';
import type { ExecutionAttempt, ProfilePair, Run } from '@releaselens/contracts';
import { FAILURE_SHORT, flowStepsById, isActive, profileShort, stepOrder } from '../labels';
import { Icon, type IconName } from './Icon';
import { CheckTag } from './CheckTag';

type Cell = { icon: IconName; text: string; kind: 'passed' | 'failed' | 'not-run' | 'unsupported' };

function cellFor(attempt: ExecutionAttempt | null, stepId: string): Cell {
  const step = attempt?.steps.find((s) => s.stepId === stepId);
  if (isUnsupportedStep(step)) return { icon: 'minus', text: 'Not supported', kind: 'unsupported' };
  if (!step || step.status === 'not_executed') {
    return { icon: 'minus', text: step?.failure?.reason === 'cancelled' ? 'Not run (cancelled)' : 'Not run', kind: 'not-run' };
  }
  if (step.status === 'passed') return { icon: 'check', text: 'Passed', kind: 'passed' };
  return { icon: 'cross', text: `Failed${step.failure ? `: ${FAILURE_SHORT[step.failure.reason as AnyFailureReason]}` : ''}`, kind: 'failed' };
}

function StepCell({ cell, side, stepId, profileId }: { cell: Cell; side: 'old' | 'new'; stepId: string; profileId: string }) {
  return (
    <td className={`cell cell-${cell.kind}`} data-testid={`cell-${profileId}-${side}-${stepId}`}>
      <span className="cell-icon"><Icon name={cell.icon} size={14} /></span> {cell.text}
    </td>
  );
}

/**
 * Steps (rows) × profiles (old and new columns). Data-driven over whatever
 * profiles the run has. An unexecuted step reads "Not run", never "Passed";
 * an unsupported profile reads "Not supported" across its whole column.
 */
export function ResultsMatrix({ run }: { run: Run }) {
  const steps = stepOrder(run);
  const flowSteps = flowStepsById(run);
  const active = isActive(run);
  const recorded = (id: string) =>
    run.pairs.flatMap((p) => [p.candidate, p.baseline]).flatMap((a) => a?.steps ?? []).find((s) => s.stepId === id);
  const unsupported = (p: ProfilePair) => p.verification === 'unsupported';

  return (
    <section className="matrix-section" aria-labelledby="matrix-title">
      <h2 id="matrix-title">Results by step</h2>
      <p className="section-lede">Old is the current version, new is the candidate. Steps after a failure were not run, so they show “Not run”.</p>
      <div className="matrix-scroll" role="region" aria-label="Results table, scrolls sideways" tabIndex={0}>
        <table className="matrix">
          <thead>
            <tr>
              <th scope="col" rowSpan={2} className="matrix-step-head">Step</th>
              {run.pairs.map((p) => (
                <th key={p.profileId} scope="colgroup" colSpan={2} className="matrix-profile">
                  <span className="matrix-profile-name" title={p.label}>{profileShort(p.label)}</span>
                  <CheckTag state={checkState(p, active)} />
                </th>
              ))}
            </tr>
            <tr>
              {run.pairs.map((p) => [
                <th key={`${p.profileId}-old`} scope="col" className="matrix-side">Old</th>,
                <th key={`${p.profileId}-new`} scope="col" className="matrix-side">New</th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {steps.map((stepId, i) => {
              const obs = recorded(stepId);
              return (
                <tr key={stepId}>
                  <th scope="row" className="matrix-step">
                    <span className="step-num">{i + 1}.</span> {capitalise(describeStepPlainly(obs?.stepType ?? '', flowSteps[stepId], obs))}
                    <code className="step-code">{stepId}</code>
                  </th>
                  {run.pairs.map((p) =>
                    unsupported(p) ? (
                      i === 0 ? (
                        <td key={p.profileId} colSpan={2} rowSpan={steps.length} className="cell cell-unsupported">
                          <span className="cell-icon"><Icon name="minus" size={14} /></span> Not supported: not run on either version
                        </td>
                      ) : null
                    ) : (
                      [
                        <StepCell key={`${p.profileId}-old`} cell={cellFor(p.baseline, stepId)} side="old" stepId={stepId} profileId={p.profileId} />,
                        <StepCell key={`${p.profileId}-new`} cell={cellFor(p.candidate, stepId)} side="new" stepId={stepId} profileId={p.profileId} />,
                      ]
                    ),
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
