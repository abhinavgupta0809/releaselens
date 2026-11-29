import type { Explanation } from '@releaselens/contracts';
import { CitedText, EvidenceLinks } from './EvidenceText';

const REASON: Record<string, string> = {
  provider_error: 'The model request failed or timed out.',
  invalid_model_output: 'The AI wrote an answer, but it broke one of our rules, so it is not shown. See “How this was tested” for which one.',
  explainer_error: 'The explanation step failed.',
  budget_exhausted: 'The configured AI spend budget is used up.',
  pending: 'The explanation has not been produced yet.',
};

/**
 * The explanation is always labelled with where it came from. Execution
 * facts elsewhere on the page never depend on it.
 */
export function ExplanationPanel({ explanation: e, evidenceLabels }: { explanation: Explanation; evidenceLabels: Record<string, string> }) {
  if (e.status === 'pending') {
    return (
      <section className="explanation" aria-label="Explanation">
        <h4 className="provenance">Explanation pending…</h4>
      </section>
    );
  }

  if (e.provenance === 'deterministic') {
    return (
      <section className="explanation explanation-deterministic" aria-label="Explanation">
        <h4 className="provenance">Deterministic evidence summary — live AI analysis not configured.</h4>
        {e.summary && <CitedText text={e.summary} labels={evidenceLabels} />}
      </section>
    );
  }

  if (e.provenance === 'unavailable') {
    return (
      <section className="explanation explanation-unavailable" aria-label="Explanation">
        <h4 className="provenance">AI explanation unavailable</h4>
        <p>{REASON[e.unavailableReason ?? ''] ?? e.unavailableReason}</p>
        {e.validationErrors.length > 0 && (
          <details className="fold">
            <summary>The checker’s exact reason</summary>
            <ul className="validation-errors">{e.validationErrors.map((err) => <li key={err}>{err}</li>)}</ul>
          </details>
        )}
        <p className="note">The screenshots, step results and observation above are unaffected.</p>
      </section>
    );
  }

  const a = e.analysis;
  return (
    <section className="explanation explanation-ai" aria-label="Explanation">
      <h4 className="provenance">
        {e.provenance === 'saved_ai' ? 'Saved AI output (recorded run)' : `Live AI explanation · ${e.model}`}
      </h4>
      {a ? (
        <>
          <p className="ai-title">{a.title}</p>
          <p>{a.summary}</p>
          <details className="fold">
          <summary>The evidence it cites, its doubts and what to check next</summary>
          <h5>Observed</h5>
          <ul>
            {a.observations.map((o) => (
              <li key={o.text}>{o.text} <EvidenceLinks ids={o.evidenceIds} labels={evidenceLabels} /></li>
            ))}
          </ul>
          <h5>Affected task and condition</h5>
          <p>{a.userImpact.statement} ({a.userImpact.affectedCondition}) <EvidenceLinks ids={a.userImpact.evidenceIds} labels={evidenceLabels} /></p>
          <h5>Suggested cause</h5>
          <p>{a.suggestedCause ? `Hypothesis: ${a.suggestedCause.statement}` : 'None suggested — no code diff was supplied.'}</p>
          {a.uncertainties.length > 0 && (
            <>
              <h5>Uncertainties</h5>
              <ul>{a.uncertainties.map((u) => <li key={u}>{u}</li>)}</ul>
            </>
          )}
          {a.nextChecks.length > 0 && (
            <>
              <h5>Next checks</h5>
              <ul>{a.nextChecks.map((c) => <li key={c}>{c}</li>)}</ul>
            </>
          )}
          </details>
        </>
      ) : (
        e.summary && <p>{e.summary}</p>
      )}
    </section>
  );
}
