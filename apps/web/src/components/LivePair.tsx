import type { CandidateBuildId, Scenario } from '@releaselens/contracts';
import { useEffect, useRef, useState } from 'react';
import { previewOrigin, type Size, SIZES } from '../prototypes';
import { Device } from './Device';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';

type Health = 'checking' | 'up' | 'down';

function useHealth(origin: string): [Health, () => void] {
  const [health, setHealth] = useState<Health>('checking');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let stop = false;
    setHealth('checking');
    // no-cors: the reply can't be read from another port, but a refused connection still rejects.
    fetch(`${origin}/__fixture/health`, { mode: 'no-cors', cache: 'no-store' })
      .then(() => !stop && setHealth('up'), () => !stop && setHealth('down'));
    return () => { stop = true; };
  }, [origin, tick]);
  return [health, () => setTick((t) => t + 1)];
}

/** Shows a fixed-size screen scaled down to the space there is, so "laptop" really is laptop-wide. */
function useFit(width: number): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry!.contentRect.width / width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);
  return [ref, scale];
}

function LiveFrame({ side, name, origin, startPath, size }: { side: 'old' | 'new'; name: string; origin: string; startPath: string; size: Size }) {
  const [round, setRound] = useState(0);
  const [health, retry] = useHealth(origin);
  const { width, height } = SIZES[size];
  const [fit, scale] = useFit(width);
  return (
    <section className={`live live-${size}`} aria-label={`${name}, usable`}>
      <header className="live-head">
        <VersionLabel side={side} name={name} />
        <button type="button" className="quiet" onClick={() => setRound((r) => r + 1)}><Icon name="restart" size={16} /> Start over</button>
      </header>
      <Device kind={size}>
        <div ref={fit} className="device-measure" style={{ width: size === 'phone' ? `min(${width}px, 100%)` : '100%', maxWidth: '100%' }}>
        {health === 'down' ? (
          <div className="device-empty" role="alert">
            <p><strong>This version isn’t running.</strong></p>
            <p>Stop the app in its terminal, run <code>pnpm dev:prototype</code> again, then try once more.</p>
            <button type="button" className="secondary" onClick={retry}>Try again</button>
          </div>
        ) : health === 'checking' ? (
          <div className="device-empty" role="status">Loading this version…</div>
        ) : (
          <div className="device-scale" style={{ width: width * scale, height: height * scale }}>
          <iframe
            key={`${origin}-${round}`}
            title={`${name}: use it yourself`}
            src={`${origin}/__preview/restart?to=${startPath}`}
            style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
          />
          </div>
        )}
        </div>
      </Device>
    </section>
  );
}

/** The old and new app, both really running. Nothing done here affects a test run. */
export function LivePair({ scenario, build, size }: { scenario: Scenario; build: { id: CandidateBuildId; label: string }; size: Size }) {
  return (
    <div className={`live-pair live-pair-${size}`}>
      <LiveFrame side="old" name="Live today" origin={previewOrigin('live')} startPath={scenario.startPath} size={size} />
      <LiveFrame key={build.id} side="new" name={build.label} origin={previewOrigin(build.id)} startPath={scenario.startPath} size={size} />
    </div>
  );
}

export function SizeToggle({ size, onChange }: { size: Size; onChange: (s: Size) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Screen size">
      {(['laptop', 'phone'] as const).map((s) => (
        <button key={s} type="button" aria-pressed={size === s} onClick={() => onChange(s)}><Icon name={s} size={17} /> {s === 'laptop' ? 'Laptop' : 'Phone size'}</button>
      ))}
    </div>
  );
}
