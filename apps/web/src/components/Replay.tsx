import type { ProfilePair, Run } from '@releaselens/contracts';
import { useEffect, useMemo, useState } from 'react';
import { artifactUrl } from '../api';
import { buildReplay, type Mark, type ReplayCell, type TabStop } from '../replay';

const FRAME_MS = 1_500;

function MarkLayer({ mark, width, height }: { mark: Mark; width: number; height: number }) {
  return (
    <svg className="replay-marks" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {mark.kind === 'box' ? (
        <rect x={mark.x - 6} y={mark.y - 6} width={mark.width + 12} height={mark.height + 12} rx="8" />
      ) : (
        <>
          <line x1={mark.from.x} y1={mark.from.y} x2={mark.to.x} y2={mark.to.y} />
          <circle className="mark-press" cx={mark.from.x} cy={mark.from.y} r="11" />
          <circle className="mark-release" cx={mark.to.x} cy={mark.to.y} r="11" />
        </>
      )}
    </svg>
  );
}

function Side({ name, cell, stopped, description }: { name: string; cell: ReplayCell; stopped: boolean; description: string }) {
  const stuck = stopped && cell.status === 'failed';
  return (
    <figure className={`replay-side${stuck ? ' replay-stuck' : ''}`}>
      <figcaption>
        <span className="replay-name">{name}</span>
        {stopped && (stuck
          ? <span className="replay-flag replay-flag-bad"><span aria-hidden="true">✕ </span>Stuck here</span>
          : cell.status === 'passed' && <span className="replay-flag replay-flag-ok"><span aria-hidden="true">✓ </span>Worked</span>)}
      </figcaption>
      {cell.artifactId ? (
        <div className="replay-shot" style={{ aspectRatio: `${cell.width} / ${cell.height}`, maxWidth: `calc(min(62vh, 620px) * ${cell.width / cell.height})` }}>
          <img src={artifactUrl(cell.artifactId)} width={cell.width} height={cell.height} alt={`${name}: ${description}`} />
          {cell.mark && <MarkLayer mark={cell.mark} width={cell.width} height={cell.height} />}
        </div>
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
        {stops.map((s, i) => <li key={i} className={s.isTarget ? 'tab-hit' : undefined}>{s.label}{s.isTarget && <span aria-hidden="true"> ✓</span>}</li>)}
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
  const [index, setIndex] = useState(Math.max(0, last));
  const [playing, setPlaying] = useState(false);
  useEffect(() => setIndex(Math.max(0, last)), [last]);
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
  const atStop = stop !== null && index === last;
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
        <Side name="Live today" cell={frame.baseline} stopped={atStop} description={frame.title} />
        <Side name="Next release" cell={frame.candidate} stopped={atStop} description={frame.title} />
      </div>
      <div className="replay-controls">
        <button type="button" onClick={() => (playing ? setPlaying(false) : play())}>{playing ? 'Pause' : 'Play'}</button>
        <button type="button" className="secondary" onClick={() => move(0)}>Start over</button>
        <button type="button" className="secondary" onClick={() => move(index - 1)} disabled={index === 0}>Back</button>
        <button type="button" className="secondary" onClick={() => move(index + 1)} disabled={index >= last}>Next</button>
        <span className="replay-dots" aria-hidden="true">
          {frames.map((f, i) => <span key={i} className={`dot${i === index ? ' dot-now' : ''}${i === last && stop ? ' dot-stop' : ''}`} />)}
        </span>
      </div>
      <p className="note">Replay of real screenshots, slowed down. Outlines and paths are drawn from the recorded positions; they are not in the screenshots.</p>
      {tabStops && <div className="tab-trails"><Tabs name="Live today" stops={tabStops.baseline} /><Tabs name="Next release" stops={tabStops.candidate} /></div>}
    </section>
  );
}
