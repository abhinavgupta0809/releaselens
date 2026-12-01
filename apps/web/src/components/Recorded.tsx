import type { ProfilePair, Run } from '@releaselens/contracts';
import { factsOf, GUIDELINE, linesNaming, stepRows, stepState } from '../details';
import { profileName } from '../labels';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';

/** What the browser recorded for one check: the measurements, then every step. */
export function Recorded({ run, pair, stepId }: { run: Run; pair: ProfilePair; stepId: string }) {
  const facts = factsOf(run, pair);
  if (facts.length === 0) return null;
  const lines = linesNaming(run, stepId);
  const message = pair.candidate?.steps.find((s) => s.status === 'failed')?.failure?.message;
  const guide = GUIDELINE[pair.profileId];
  return (
    <section className="recorded" aria-label="What the browser recorded">
      <h3>What the browser recorded <span>as “{profileName(pair)}”</span></h3>
      <div className="matrix-scroll" role="region" aria-label="Measurements, scrolls sideways" tabIndex={0}>
        <table className="recorded-table">
          <thead><tr><th scope="col">Measured</th><th scope="col"><VersionLabel side="old" /></th><th scope="col"><VersionLabel side="new" /></th></tr></thead>
          <tbody>{facts.map((f) => <tr key={f.what} className={f.differs && f.what !== 'Time spent on that step' ? 'recorded-differs' : undefined}><th scope="row">{f.what}</th><td>{f.old}</td><td>{f.next}</td></tr>)}</tbody>
        </table>
      </div>
      {message && <p className="recorded-message"><strong>In the browser’s own record:</strong> {message}</p>}
      <details className="fold">
        <summary>Every step, on both versions</summary>
        <div className="matrix-scroll" role="region" aria-label="Steps, scrolls sideways" tabIndex={0}>
        <table className="recorded-table">
          <thead><tr><th scope="col">Step</th><th scope="col"><VersionLabel side="old" /></th><th scope="col"><VersionLabel side="new" /></th></tr></thead>
          <tbody>
            {stepRows(run, pair).map((r) => (
              <tr key={r.id} className={r.next?.status === 'failed' ? 'recorded-differs' : undefined}>
                <th scope="row">{r.n}. {r.words}</th>
                {[r.old, r.next].map((s, i) => <td key={i}><Icon name={s?.status === 'passed' ? 'check' : s?.status === 'failed' ? 'cross' : 'minus'} size={15} /> {stepState(s)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </details>
      {lines && (
        <div className="recorded-code">
          <h4>Changed code that names this control</h4>
          {lines.length === 0 ? <p className="note">No changed line names it. The cause may be elsewhere in the release.</p> : (
            <pre tabIndex={0}>{lines.map((l, i) => <span key={i} className={`diff-${l.kind}`}>{l.kind === 'added' ? '+ ' : '− '}{l.where}: {l.text}{'\n'}</span>)}</pre>
          )}
          <p className="note">Found by matching the name, with no AI. A place to look, not a proven cause.</p>
        </div>
      )}
      {guide && <p className="note">Related guideline: <a href={guide.url} target="_blank" rel="noreferrer">{guide.id}, {guide.name}</a>. This test isn’t an accessibility audit.</p>}
    </section>
  );
}
