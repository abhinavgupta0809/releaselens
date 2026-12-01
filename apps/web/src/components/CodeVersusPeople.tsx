import type { CandidateBuildId, Run } from '@releaselens/contracts';
import { profileName } from '../labels';
import { callsChanged, codeDiff, linesChanged } from '../prototypes';
import { Icon } from './Icon';

/** The two kinds of answer, side by side: what changed in the code, and who can still finish. */
export function CodeVersusPeople({ run, buildId }: { run: Run; buildId: CandidateBuildId }) {
  const d = codeDiff(buildId);
  if (!d) return null;
  return (
    <section className="versus-people" aria-label="Code difference and regression test">
      <div>
        <h2>Code difference</h2>
        <dl><dt>HTML</dt><dd>{linesChanged(d.html)}</dd><dt>CSS</dt><dd>{linesChanged(d.css)}</dd><dt>API</dt><dd>{callsChanged(d.api)}</dd></dl>
        <p className="note">Says what changed.</p>
      </div>
      <div>
        <h2>Regression test</h2>
        <dl>
          {run.pairs.map((p) => (
            <div key={p.profileId} className="vp-row">
              <dt>{profileName(p)}</dt>
              <dd className={p.comparison === 'observed_regression' ? 'bad' : p.comparison === 'no_detected_regression' ? 'good' : undefined}>
                {p.comparison === 'observed_regression' ? <><Icon name="cross" size={15} /> {p.profileId === 'pointer_cancel' ? 'can’t take back a mistake' : p.profileId === 'double_press' ? 'counts twice' : 'can’t finish'}</>
                  : p.comparison === 'no_detected_regression' ? <><Icon name="check" size={15} /> same as today</> : 'no result'}
              </dd>
            </div>
          ))}
        </dl>
        <p className="note">Says who it stops.</p>
      </div>
    </section>
  );
}
