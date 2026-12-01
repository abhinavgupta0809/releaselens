import type { CandidateBuildId, Scenario } from '@releaselens/contracts';
import { capturedAt, liveScreens, liveShot, lookOf, nextScreens, nextShot, type Size, SIZES } from '../prototypes';
import { formatTime } from '../labels';
import { Device } from './Device';
import { VersionLabel } from './VersionLabel';

/** The whole journey: old above new, joined by how much changed on each screen. Choosing one opens it below. */
export function FlowStrip({ scenario, build, size, screen, onPick }: {
  scenario: Scenario; build: { id: CandidateBuildId; label: string }; size: Size; screen: string; onPick: (screen: string) => void;
}) {
  const next = nextScreens(build.id);
  const stuckAt = next.findIndex((s) => !s.reached[size]);
  const { width, height } = SIZES[size];
  return (
    <section className="flow-map" aria-label="Old flow and new flow">
      <p className="flow-sides"><VersionLabel side="old" name="Live today" /> on top, <VersionLabel side="new" name={build.label} /> below</p>
      <ol className={`flow flow-${size}`} aria-label="Screens, old above new">
        {liveScreens(scenario).map((s, i) => {
          const look = lookOf(build.id, size, s.id);
          const n = look?.changes.length ?? 0;
          const state = !look ? 'blocked' : n > 0 ? 'changed' : 'same';
          const words = state === 'blocked' ? (i === stuckAt ? 'Couldn’t get here' : 'Not reached') : n > 0 ? `${n} ${n === 1 ? 'change' : 'changes'}` : look!.pixels === 0 ? 'Looks identical' : 'No change';
          return (
            <li key={s.id}>
              <button type="button" className={`flow-pick flow-is-${state}`} aria-pressed={screen === s.id} aria-label={`Screen ${i + 1}, ${s.label}: ${words}`} onClick={() => onPick(s.id)}>
                <span className="flow-label"><b>{i + 1}</b> {s.label}</span>
                <Device kind={size}><img src={liveShot(scenario, size, s.id)} width={width} height={height} loading="lazy" alt="" /></Device>
                <span className="flow-link">{words}</span>
                <Device kind={size} tone={state === 'blocked' && i === stuckAt ? 'bad' : undefined}>
                  {look ? <img src={nextShot(build.id, size, s.id)} width={width} height={height} loading="lazy" alt="" />
                    : <span className="flow-blocked" style={{ aspectRatio: `${width} / ${height}` }}>{i === stuckAt ? `Stopped at “${next[i - 1]?.label}”` : ''}</span>}
                </Device>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="note">Pictures taken {formatTime(capturedAt)} by clicking through both real versions with a mouse. Changes are measured in the browser, not guessed by AI. People who don’t use a mouse may get further or less far; the test finds out.</p>
    </section>
  );
}
