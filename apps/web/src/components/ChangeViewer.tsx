import type { CandidateBuildId, Scenario } from '@releaselens/contracts';
import { useState } from 'react';
import { type Box, type Change, codeDiff, linesChanged, liveShot, type Look, lookOf, nextScreens, nextShot, type Size, SIZES } from '../prototypes';
import { Device } from './Device';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';

type Release = { id: CandidateBuildId; label: string };
const WORD: Record<Change['kind'], string> = { added: 'New', removed: 'Gone', changed: 'Changed' };
/** More marks than this and nobody can read the picture; the rest are listed under it. */
const MARKED = 6;

function Pins({ changes, side, active, size }: { changes: Change[]; side: 'old' | 'next'; active: number | null; size: Size }) {
  const { width, height } = SIZES[size];
  const pct = (n: number, of: number) => `${(n / of) * 100}%`;
  const near = size === 'laptop' ? 56 : 34; // a badge's width in picture pixels
  const placed: { x: number; y: number }[] = [];
  return changes.map((c, i) => c[side].map((b: Box, n) => {
    const x = Math.max(0, b.x); const y = Math.max(0, b.y);
    if (x >= width || y >= height) return null;
    const w = Math.min(width - x, b.width - (x - b.x)); const h = Math.min(height - y, b.height - (y - b.y));
    // Badges that would land on each other sit side by side.
    let shift = 0;
    if (n === 0) {
      while (placed.some((p) => Math.abs(p.x - (x + shift * near)) < near && Math.abs(p.y - y) < near)) shift += 1;
      placed.push({ x: x + shift * near, y });
    }
    return (
      <span key={`${i}-${n}`} aria-hidden="true" className={`pin pin-${c.kind}${active === i ? ' pin-on' : active === null ? '' : ' pin-off'}`}
        style={{ left: pct(x, width), top: pct(y, height), width: pct(w, width), height: pct(h, height) }}>
        {n === 0 && <b style={{ left: (x < 14 ? 4 : -13) + shift * 28, top: y < 14 ? 4 : -13 }}>{i + 1}</b>}
      </span>
    );
  }));
}

function Detail({ d }: { d: Change['details'][number] }) {
  const value = (v: string) => (d.swatch ? <span className="swatch"><i style={{ background: v }} /><span className="visually-hidden">{v}</span></span> : <span>{v}</span>);
  return (
    <li><span className="detail-name">{d.label}</span>{d.from !== undefined && <>{value(d.from)} <span aria-label="to">→</span></>} {d.to !== undefined && value(d.to)}</li>
  );
}

/** Both pictures of one screen with every measured difference numbered, and the same numbers in a list. */
export function ChangeViewer({ scenario, build, size, screen }: { scenario: Scenario; build: Release; size: Size; screen: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const active = hover ?? held;
  const look: Look | null = lookOf(build.id, size, screen);
  const { width, height } = SIZES[size];
  const shot = (side: 'old' | 'new') => (side === 'old' ? liveShot(scenario, size, screen) : nextShot(build.id, size, screen));
  const label = nextScreens(build.id).find((s) => s.id === screen)?.label ?? screen;
  if (!look) {
    return (
      <div className="viewer viewer-empty">
        <Device kind={size}><img src={shot('old')} width={width} height={height} alt={`Live today: ${label}`} /></Device>
        <p><strong>{build.label} never gets to “{label}”.</strong> Clicking through it as a person would stopped on an earlier screen, so there’s no new picture to compare.</p>
      </div>
    );
  }
  const code = codeDiff(build.id);
  const marked = look.changes.slice(0, MARKED);
  const rest = look.changes.slice(MARKED);
  return (
    <div className={`viewer viewer-${size}`}>
      <div className="viewer-pair">
        {(['old', 'new'] as const).map((side) => (
          <figure key={side}>
            <figcaption><VersionLabel side={side} name={side === 'old' ? 'Live today' : build.label} /></figcaption>
            <Device kind={size}>
              <div className={`viewer-shot${active !== null && marked[active]![side === 'old' ? 'old' : 'next'].length === 0 ? ' viewer-dim' : ''}`}>
                <img src={shot(side)} width={width} height={height} alt={`${side === 'old' ? 'Live today' : build.label}: ${label}`} />
                <Pins changes={marked} side={side === 'old' ? 'old' : 'next'} active={active} size={size} />
              </div>
            </Device>
          </figure>
        ))}
      </div>
      <section className="change-list" aria-label={`What changed on ${label}`}>
        {look.changes.length === 0 ? (
          <div className="no-change">
            <h3>{look.pixels === 0 ? 'Nothing. Every pixel is the same.' : 'No element moved or changed its look.'}</h3>
            <p>{code && code.html.added + code.html.removed + code.css.added + code.css.removed > 0 && <>The code did change: HTML {linesChanged(code.html)}, CSS {linesChanged(code.css)}. </>}If that stops anyone, you can’t see it from here. That’s what the test is for.</p>
          </div>
        ) : (
          <>
            <h3>{look.changes.length} {look.changes.length === 1 ? 'change' : 'changes'} on this screen</h3>
            <ol>
              {marked.map((c, i) => (
                <li key={c.what + c.kind}>
                  <button type="button" className={`change change-${c.kind}`} aria-pressed={held === i}
                    onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onClick={() => setHeld(held === i ? null : i)}>
                    <b className="change-num">{i + 1}</b>
                    <span><span className="change-what"><em>{WORD[c.kind]}</em> {c.what}</span>
                      {c.details.length > 0 && <ul>{c.details.slice(0, 4).map((d) => <Detail key={d.label} d={d} />)}</ul>}</span>
                  </button>
                </li>
              ))}
            </ol>
            {rest.length > 0 && <p className="note">And {rest.length} smaller: {rest.map((c) => c.what).join('; ')}.</p>}
          </>
        )}
      </section>
    </div>
  );
}

/** One picture over the other with a handle to drag. The handle is a real slider, so arrow keys work. */
export function SlideCompare({ scenario, build, size, screen, from = 50 }: { scenario: Scenario; build: Release; size: Size; screen: string; from?: number }) {
  const [at, setAt] = useState(from);
  const { width, height } = SIZES[size];
  if (!lookOf(build.id, size, screen)) return <p className="note">{build.label} never gets to this screen, so there’s nothing to slide over.</p>;
  return (
    <div className={`slide slide-${size}`}>
      <p className="slide-names"><VersionLabel side="old" name="Live today" /><VersionLabel side="new" name={build.label} /></p>
      <Device kind={size}>
        <div className="slide-stage" style={{ '--at': `${at}%` } as React.CSSProperties}>
          <img src={nextShot(build.id, size, screen)} width={width} height={height} alt={`${build.label}, on the right of the handle`} />
          <img className="slide-old" src={liveShot(scenario, size, screen)} width={width} height={height} alt="Live today, on the left of the handle" />
          <span className="slide-line" aria-hidden="true"><span className="slide-grip"><Icon name="left" size={15} /><Icon name="right" size={15} /></span></span>
          <input type="range" min={0} max={100} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Slide between the old and new version" aria-valuetext={`${at}% old version`} />
        </div>
      </Device>
    </div>
  );
}
