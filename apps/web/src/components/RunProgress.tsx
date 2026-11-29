import type { Run } from '@releaselens/contracts';
import { PROFILE_PLAIN, profileName } from '../labels';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';

/** What the browser is doing right now, from recorded progress only. */
export function RunProgress({ run, onCancel }: { run: Run; onCancel: () => void }) {
  const next = run.pairs.flatMap((p) => (p.verification === 'unsupported' ? [] : (['baseline', 'candidate'] as const).map((side) => ({ p, side })))).find(({ p, side }) => !p[side]);
  return (
    <section className="progress" aria-labelledby="progress-title">
      <h2 id="progress-title">A real browser is trying it now</h2>
      <ul>
        {run.pairs.filter((p) => p.verification !== 'unsupported').map((p) => (
          <li key={p.profileId}>
            <strong>{profileName(p)}</strong>
            <span className="who-hint">{PROFILE_PLAIN[p.profileId]?.hint}</span>
            {(['baseline', 'candidate'] as const).map((side) => {
              const state = p[side] ? 'done' : next?.p === p && next.side === side ? 'now' : 'wait';
              return (
                <span key={side} className={`lane lane-${state}`}>
                  <VersionLabel side={side === 'baseline' ? 'old' : 'new'} />
                  <span>{state === 'done' ? <><Icon name="check" size={15} /> Finished trying</> : state === 'now' ? 'Trying now…' : 'Waiting'}</span>
                </span>
              );
            })}
          </li>
        ))}
      </ul>
      <div className="progress-foot">
        <p role="status" aria-live="polite">{run.stage === 'analyzing' ? 'Writing the explanation…' : `${run.progress.completedExecutions} of ${run.progress.totalExecutions} tries finished`}</p>
        {run.status === 'cancelling' ? <p>Cancelling…</p> : <button type="button" className="secondary" onClick={onCancel}>Cancel the test</button>}
      </div>
    </section>
  );
}
