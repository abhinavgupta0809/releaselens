import type { Run } from '@releaselens/contracts';
import { COMPARISON_NOTE, formatTime, isActive } from '../labels';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Coverage before verdicts: what was compared, what was not, and why.
 * There is deliberately no "safe to release" state.
 */
export function CoverageSummary({ run }: { run: Run }) {
  const compared = run.pairs.filter((p) => p.comparison !== null && p.comparison !== 'inconclusive');
  const unsupported = run.pairs.filter((p) => p.verification === 'unsupported');
  const inconclusive = run.pairs.filter((p) => p.comparison === 'inconclusive');
  const regressions = run.findings.filter((f) => f.comparison === 'observed_regression').length;

  let headline: string;
  if (isActive(run)) headline = 'Run in progress — results below are partial.';
  else if (run.status === 'cancelled') headline = 'Run cancelled. Evidence captured before cancellation is kept.';
  else if (regressions > 0) headline = `${plural(regressions, 'observed regression')} in ${plural(compared.length, 'completed comparison')}`;
  else if (compared.length > 0) headline = `No regression detected in ${plural(compared.length, 'completed comparison')}`;
  else headline = 'No completed comparison — nothing can be concluded from this run.';

  return (
    <section className="coverage" aria-label="Coverage">
      {run.source === 'recorded' && (
        <p className="banner">Recorded run from {formatTime(run.createdAt)} — not a live execution</p>
      )}
      <p className="headline">{headline}</p>
      {run.error && <p className="note">Run error: {run.error.message}</p>}
      <ul>
        {unsupported.map((p) => <li key={p.profileId}>{p.label}: Not executed — unsupported, excluded from coverage</li>)}
        {inconclusive.map((p) => (
          <li key={p.profileId}>{p.label}: Inconclusive — {COMPARISON_NOTE[p.comparisonNote ?? ''] ?? p.comparisonNote}</li>
        ))}
      </ul>
    </section>
  );
}
