import type { ProfilePair, Run } from '@releaselens/contracts';
import { useEffect, useMemo, useState } from 'react';
import { artifactUrl } from '../api';
import { Device, deviceFor, Marks } from './Device';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';
import { buildReplay, type Mark, type ReplayCell, type TabStop } from '../replay';

const FRAME_MS = 1_500;

function PathMark({ mark, width, height }: { mark: Extract<Mark, { kind: 'path' }>; width: number; height: number }) {
  return (
    <svg className="replay-marks" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <line x1={mark.from.x} y1={mark.from.y} x2={mark.to.x} y2={mark.to.y} />
      <circle className="mark-press" cx={mark.from.x} cy={mark.from.y} r="11" />
      <circle className="mark-release" cx={mark.to.x} cy={mark.to.y} r="11" />
    </svg>
  );
}

// Desktop screenshots of these short pages are mostly empty below; show the top, unless a mark sits lower.
// The full screenshots stay one click away in the card.
const DESKTOP_CROP = 0.6;
function shownShare(cell: ReplayCell): number {
  if (cell.width < 1_000) return 1;
  const lowest = cell.mark === null ? 0 : cell.mark.kind === 'box' ? cell.mark.y + cell.mark.height : Math.max(cell.mark.from.y, cell.mark.to.y);
  return lowest + 24 > cell.height * DESKTOP_CROP ? 1 : DESKTOP_CROP;
}

const FLAGS = { stop: { bad: 'Stuck here', ok: 'Worked' }, slip: { bad: 'Went through', ok: 'Cancelled' } };

function Side({ name, cell, stopped, flags, share, description }: {
  name: string; cell: ReplayCell; stopped: boolean; flags: { bad: string; ok: string }; share: number; description: string;
}) {
  const stuck = stopped && cell.status === 'failed';
  return (
    <figure className={`replay-side${stuck ? ' replay-stuck' : ''}`}>
      <figcaption>
        <VersionLabel side={name === 'Live today' ? 'old' : 'new'} name={name} />
        {stopped && (stuck
          ? <span className="replay-flag replay-flag-bad"><Icon name="cross" size={15} />{flags.bad}</span>
          : cell.status === 'passed' && <span className="replay-flag replay-flag-ok"><Icon name="check" size={15} />{flags.ok}</span>)}
      </figcaption>
      {cell.artifactId ? (
        <Device kind={deviceFor(cell.width)} tone={stopped ? (stuck ? 'bad' : 'ok') : undefined}>
          <div className="replay-shot" style={{ aspectRatio: `${cell.width} / ${cell.height * share}` }}>
            <div className="replay-full" style={{ aspectRatio: `${cell.width} / ${cell.height}` }}>
              <img src={artifactUrl(cell.artifactId)} width={cell.width} height={cell.height} alt={`${name}: ${description}`} />
              {cell.mark?.kind === 'path' && <PathMark mark={cell.mark} width={cell.width} height={cell.height} />}
              {cell.mark?.kind === 'box' && <Marks marks={[{ tone: cell.mark.tone, box: cell.mark, label: cell.mark.label }]} width={cell.width} height={cell.height} />}
            </div>
          </div>
        </Device>
      ) : (
        <p className="replay-empty">No screenshot recorded for this step.</p>
      )}
      {cell.caption && <p className="replay-caption">{cell.caption}</p>}
    </figure>
  );
}

function Tabs({ name, stops }: { name: string; stops: TabStop[] }) {
  return (
    <div>
      <h5>{name}: where Tab went</h5>
      <ol className="tab-trail">
        {stops.map((s, i) => <li key={i} className={s.isTarget ? 'tab-hit' : undefined}>{s.label}{s.isTarget && <> <Icon name="check" size={14} /></>}</li>)}
        {!stops.some((s) => s.isTarget) && <li className="tab-miss">never reached the control</li>}
      </ol>
    </div>
  );
}

/**
 * Both versions doing the same task, one recorded step at a time. Opens on the
 * moment they differ and only plays when asked.
 */
export function Replay({ run, pair }: { run: Run; pair: ProfilePair }) {
  const { frames, stop, tabStops } = useMemo(() => buildReplay(run, pair), [run, pair]);
  const last = frames.length - 1;
  const firstDifferent = stop ? frames.findIndex((f) => f.stepId === stop.stepId) : last;
  const opening = Math.max(0, firstDifferent);
  const [index, setIndex] = useState(opening);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setIndex(opening), [opening]);
  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex((i) => Math.min(last, i + 1)), FRAME_MS);
    return () => clearTimeout(timer);
  }, [playing, index, last]);

  const frame = frames[Math.min(index, last)];
  if (!frame) return <p className="note">Nothing to replay: this check did not run on both versions.</p>;
  const atStop = stop !== null && frame.stepId === stop.stepId;
  const flags = frames.some((f) => f.phase === 'probe') ? FLAGS.slip : FLAGS.stop;
  const share = Math.max(shownShare(frame.baseline), shownShare(frame.candidate));
  const play = () => {
    if (index >= last) setIndex(0);
    setPlaying(true);
  };
  const move = (to: number) => {
    setPlaying(false);
    setIndex(Math.max(0, Math.min(last, to)));
  };

  return (
    <section className="replay" aria-label="Replay of both versions">
      <p className="replay-step" role="status" aria-live="polite"><strong>Step {frame.step} of {frame.total}</strong> {frame.title}</p>
      <div className="replay-sides">
        <Side name="Live today" cell={frame.baseline} stopped={atStop} flags={flags} share={share} description={frame.title} />
        <Side name="Next release" cell={frame.candidate} stopped={atStop} flags={flags} share={share} description={frame.title} />
      </div>
      <div className="replay-controls">
        <button type="button" onClick={() => (playing ? setPlaying(false) : play())}><Icon name={playing ? 'pause' : 'play'} size={16} /> {playing ? 'Pause' : 'Play'}</button>
        <button type="button" className="secondary" onClick={() => move(0)}>Start over</button>
        <button type="button" className="secondary" onClick={() => move(index - 1)} disabled={index === 0}>Back</button>
        <button type="button" className="secondary" onClick={() => move(index + 1)} disabled={index >= last}>Next</button>
        <span className="replay-dots" aria-hidden="true">
          {frames.map((f, i) => <span key={i} className={`dot${i === index ? ' dot-now' : ''}${i === last && stop ? ' dot-stop' : ''}`} />)}
        </span>
      </div>
      <p className="note">Replay of real screenshots, slowed down. Outlines and paths are drawn from the recorded positions; they are not in the screenshots.{share < 1 && ' Showing the top of each screen; full screenshots are below.'}</p>
      {tabStops && <div className="tab-trails"><Tabs name="Live today" stops={tabStops.baseline} /><Tabs name="Next release" stops={tabStops.candidate} /></div>}
    </section>
  );
}
