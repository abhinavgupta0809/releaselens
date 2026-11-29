import type { CandidateBuildId, Scenario } from '@releaselens/contracts';
import { callsChanged, codeDiff, type LineDiff, linesChanged } from '../prototypes';

function Lines({ title, diff }: { title: string; diff: LineDiff }) {
  return (
    <section className="diff" aria-label={`${title} difference`}>
      <h3>{title} <span className="diff-count">{linesChanged(diff)}</span></h3>
      {diff.lines.length === 0 ? <p className="note">Identical.</p> : (
        <pre tabIndex={0}>{diff.lines.map((l, i) => (
          <span key={i} className={`diff-${l.kind}`}>{l.kind === 'added' ? '+ ' : '− '}{l.text}{'\n'}</span>
        ))}</pre>
      )}
    </section>
  );
}

/** The real difference between the two versions, and the limit of knowing it. */
export function CodeDiffView({ scenario, build }: { scenario: Scenario; build: { id: CandidateBuildId; label: string } }) {
  const d = codeDiff(build.id);
  if (!d) return <p className="note">No code difference was captured for this release.</p>;
  return (
    <>
      <table className="compare-table">
        <caption>All four next releases of the {scenario.name.toLowerCase()}, by what changed in the code</caption>
        <thead><tr><th scope="col">Release</th><th scope="col">HTML</th><th scope="col">CSS</th><th scope="col">API calls</th><th scope="col">Can everyone still finish?</th></tr></thead>
        <tbody>
          {scenario.builds.map((b) => {
            const x = codeDiff(b.id);
            return (
              <tr key={b.id} className={b.id === build.id ? 'row-now' : undefined}>
                <th scope="row">{b.label}{b.id === build.id && <span className="row-tag">you’re looking at this one</span>}</th>
                <td>{x ? linesChanged(x.html) : '?'}</td><td>{x ? linesChanged(x.css) : '?'}</td><td>{x ? callsChanged(x.api) : '?'}</td>
                <td className="cant-tell">The difference doesn’t say</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="lede">
        Guess which of these four stops someone. A big change can be harmless and a one-line change can lock people out, because code says <em>what changed</em>, not <em>who gets stuck</em>.
        Checking that people can still finish is a <strong>regression test</strong>, and it means actually using both versions.
      </p>
      <details className="fold">
        <summary>Read {build.label}’s actual changes</summary>
        <div className="diffs">
          <Lines title="HTML" diff={d.html} />
          <Lines title="CSS" diff={d.css} />
          <section className="diff" aria-label="API difference">
            <h3>API calls <span className="diff-count">{callsChanged(d.api)}</span></h3>
            <pre tabIndex={0}>{d.api.list.join('\n')}</pre>
          </section>
        </div>
        <p className="note">Compared on the screens both versions reach with a mouse on a laptop-sized screen.</p>
      </details>
    </>
  );
}
