import type { Run, Side } from '@releaselens/contracts';
import { describeStepPlainly } from '@releaselens/analysis/plain-english';
import { useEffect, useState } from 'react';
import { artifactUrl } from '../api';
import { flowStepsById, PROFILE_PLAIN, profileName, stepOrder } from '../labels';
import { Device, deviceFor } from './Device';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';

type Frame = NonNullable<Run['live']>;

function LiveScreen({ side, frame, run, now }: { side: Side; frame: Frame | null; run: Run; now: boolean }) {
  const order = stepOrder(run);
  const steps = flowStepsById(run);
  const label = side === 'baseline' ? 'Live today' : 'Next release';
  return (
    <figure className="live-screen">
      <figcaption><VersionLabel side={side === 'baseline' ? 'old' : 'new'} />{now && <span className="lane-now">Trying now</span>}</figcaption>
      {frame ? (
        <>
          <Device kind={deviceFor(frame.width)}>
            <img src={artifactUrl(frame.artifactId)} width={frame.width} height={frame.height} alt={`${label}, latest screen the test saw`} />
          </Device>
          <p>Step {order.indexOf(frame.stepId) + 1} of {order.length}: {describeStepPlainly(steps[frame.stepId]?.type ?? '', steps[frame.stepId])}</p>
        </>
      ) : <div className="live-wait">Waiting its turn</div>}
    </figure>
  );
}

/** The test as it happens: the latest real screenshot from each version, and who has finished trying. */
export function RunProgress({ run, onCancel }: { run: Run; onCancel: () => void }) {
  const [frames, setFrames] = useState<Partial<Record<Side, Frame>>>({});
  const live = run.live ?? null;
  useEffect(() => {
    if (live) setFrames((f) => ({ ...(f.baseline?.profileId === live.profileId || f.candidate?.profileId === live.profileId ? f : {}), [live.side]: live }));
  }, [live?.artifactId]);
  // A version that finished between two polls still shows its last real screen, never "waiting".
  const lastOf = (side: Side): Frame | null => {
    const id = live?.profileId;
    if (!id || !run.pairs.find((p) => p.profileId === id)?.[side]) return null;
    const a = run.artifacts.filter((x) => x.profileId === id && x.side === side).at(-1);
    return a ? { profileId: id, side, stepId: a.stepId, artifactId: a.id, width: a.width, height: a.height } : null;
  };
  const person = run.pairs.find((p) => p.profileId === live?.profileId);
  const next = run.pairs.flatMap((p) => (p.verification === 'unsupported' ? [] : (['baseline', 'candidate'] as const).map((side) => ({ p, side })))).find(({ p, side }) => !p[side]);
  return (
    <section className="progress" aria-labelledby="progress-title">
      <h2 id="progress-title">{run.stage === 'analyzing' ? 'The browser is done. Preparing the explanation' : person ? `Trying it as: ${profileName(person)}` : 'Starting a real browser'}</h2>
      {person && <p className="section-lede">{PROFILE_PLAIN[person.profileId]?.hint}. A real browser is using both versions; these are its screens.</p>}
      <div className="live-screens">
        {(['baseline', 'candidate'] as const).map((side) => <LiveScreen key={side} side={side} frame={(frames[side]?.profileId === live?.profileId ? frames[side] : null) ?? lastOf(side)} run={run} now={run.stage === 'executing' && live?.side === side} />)}
      </div>
      <ul className="lanes">
        {run.pairs.filter((p) => p.verification !== 'unsupported').map((p) => (
          <li key={p.profileId}>
            <strong>{profileName(p)}</strong>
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
