import type { Finding, ProfilePair } from '@releaselens/contracts';
import { COMPARISON_LABEL } from '../labels';

/** What the browser actually recorded at the failed step. Not model output. */
export function ObservationPanel({ finding, pair }: { finding: Finding; pair: ProfilePair }) {
  const failed = pair.candidate?.steps.find((s) => s.stepId === finding.stepId);
  const baselineStep = pair.baseline?.steps.find((s) => s.stepId === finding.stepId);
  const facts = failed?.targetFacts;
  return (
    <section className="observation" aria-label="Observation">
      <h4>Observation · {COMPARISON_LABEL[finding.comparison]}</h4>
      <p>
        <a href={`#step-candidate-${finding.stepId}`}>Candidate step “{finding.stepId}”</a>: {failed?.failure?.message ?? 'failed'}
      </p>
      {facts && (
        <p className="facts">
          Recorded target facts: {facts.matchCount} visible match, {facts.hiddenMatchCount} hidden match
          {facts.visible !== null && `, visible: ${facts.visible ? 'yes' : 'no'}`}
          {facts.enabled !== null && `, enabled: ${facts.enabled ? 'yes' : 'no'}`}.
        </p>
      )}
      <p>
        <a href={`#step-baseline-${finding.stepId}`}>Baseline step “{finding.stepId}”</a>: {baselineStep?.status === 'passed' ? 'passed' : baselineStep?.status.replace('_', ' ')}
        {pair.baseline?.outcome === 'completed' && ', and the baseline reached its final success check.'}
      </p>
    </section>
  );
}
