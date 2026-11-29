import type { CandidateBuildId, Scenario } from '@releaselens/contracts';
import { useEffect, useRef, useState } from 'react';
import { liveScreens, nextScreens, prototypeUrl, type Screen, type Size, SIZES } from '../prototypes';
import { Device, Marks, type ScreenMark } from './Device';
import { Icon } from './Icon';
import { VersionLabel } from './VersionLabel';

/** Shows a fixed-size screen scaled to the space there is, so "laptop" really is laptop-wide. */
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

/**
 * One version as a clickable HTML/CSS prototype in a simulated device. `version` is a release id, or the app
 * itself for the version live today. `jump` sends it to a screen again even if it is already the opening screen.
 */
export function Prototype({ scenario, version, size, start = 'start', jump = 0, marks = [], tone, label }: {
  scenario: Scenario; version: CandidateBuildId | Scenario; size: Size; start?: string; jump?: number; marks?: ScreenMark[]; tone?: 'bad' | 'ok'; label?: string;
}) {
  const isLive = typeof version !== 'string';
  const name = label ?? (isLive ? 'Live today' : scenario.builds.find((b) => b.id === version)?.label ?? 'Next release');
  const screens: Screen[] = isLive ? liveScreens(scenario) : nextScreens(version);
  const { width, height } = SIZES[size];
  const [fit, scale] = useFit(width);
  const [round, setRound] = useState(0);
  const [screen, setScreen] = useState(start);
  const frame = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => setScreen(start), [start, jump, size]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { releaselens?: unknown; screen?: unknown } | null;
      if (e.source === frame.current?.contentWindow && data?.releaselens === 'screen' && typeof data.screen === 'string') setScreen(data.screen);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const at = screens.findIndex((s) => s.id === screen);
  const last = screens.at(-1);
  const finished = at === screens.length - 1;
  return (
    <section className={`proto proto-${size}`} aria-label={`${name}, clickable`}>
      <header className="live-head">
        <VersionLabel side={isLive ? 'old' : 'new'} name={name} />
        <button type="button" className="quiet" onClick={() => { setRound((r) => r + 1); setScreen(start); }}><Icon name="restart" size={16} /> Start over</button>
      </header>
      <Device kind={size} tone={tone}>
        <div ref={fit}>
          <div className="proto-fit" style={{ width: width * scale, height: height * scale }}>
            <iframe
              ref={frame}
              key={`${prototypeUrl(version, start)}-${round}-${jump}-${size}`}
              title={`${name}: click through it`}
              src={prototypeUrl(version, start)}
              sandbox="allow-scripts allow-forms"
              style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}
            />
            {screen === start && <Marks marks={marks} width={width} height={height} />}
          </div>
        </div>
      </Device>
      <p className="proto-where" role="status">
        {finished ? <span className="good"><Icon name="check" size={16} /> Finished: {last?.label.toLowerCase()}</span>
          : at >= 0 ? <>Screen {at + 1} of {screens.length}: {screens[at]!.label}</> : 'Loading'}
      </p>
    </section>
  );
}

/** The old and new version side by side, both clickable. */
export function PrototypePair({ scenario, build, size, start, jump }: { scenario: Scenario; build: { id: CandidateBuildId; label: string }; size: Size; start?: string; jump?: number }) {
  return (
    <div className={`live-pair live-pair-${size}`}>
      <Prototype scenario={scenario} version={scenario} size={size} start={start} jump={jump} />
      <Prototype key={build.id} scenario={scenario} version={build.id} size={size} start={start} jump={jump} />
    </div>
  );
}

export function SizeToggle({ size, onChange }: { size: Size; onChange: (s: Size) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Screen size">
      {(['laptop', 'phone'] as const).map((s) => (
        <button key={s} type="button" aria-pressed={size === s} onClick={() => onChange(s)}><Icon name={s} size={17} /> {s === 'laptop' ? 'Laptop' : 'Phone'}</button>
      ))}
    </div>
  );
}
