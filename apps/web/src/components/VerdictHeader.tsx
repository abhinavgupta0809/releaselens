import { CHECK_STATES, countChecks, verdictHeadline } from '@releaselens/analysis/plain-english';
import type { Run } from '@releaselens/contracts';
import { isActive, RUN_STATUS_LABEL, STAGE_LABEL } from '../labels';
import { CheckTag } from './CheckTag';
import { CoverageSummary } from './CoverageSummary';

/**
 * Counts, not a verdict on the release. Each check is the test case run
 * under one profile on both versions. The decision stays with the reviewer.
 */
export function VerdictHeader({ run }: { run: Run }) {
  const active = isActive(run);
  const counts = countChecks(run.pairs, active);
  const states = CHECK_STATES.filter((s) => counts[s] > 0);
  return (
    <section className="verdict" aria-labelledby="verdict-headline">
      <h2 id="verdict-headline" className="verdict-headline">{verdictHeadline(counts)}</h2>
      <ul className="verdict-chips" aria-label="Checks by result">
        {states.map((s) => (
          <li key={s}><CheckTag state={s} /> <span className="chip-count">× {counts[s]}</span></li>
        ))}
      </ul>
      <p className="verdict-status" role="status" aria-live="polite">
        {RUN_STATUS_LABEL[run.status]} — {STAGE_LABEL[run.stage]} · {run.progress.completedExecutions} of {run.progress.totalExecutions} browser executions finished
      </p>
      <p className="verdict-explainer">
        Each check runs the same test case on the old and new versions under one setup. These counts describe what the test
        saw; the release decision is yours.
      </p>
      <CoverageSummary run={run} />
    </section>
  );
}
