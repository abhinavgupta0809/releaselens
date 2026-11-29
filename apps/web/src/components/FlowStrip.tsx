import type { CandidateBuildId, Scenario } from '@releaselens/contracts';
import { capturedAt, liveScreens, liveShot, nextScreens, nextShot, type Screen, type Size, SIZES } from '../prototypes';
import { formatTime } from '../labels';
import { Device } from './Device';
import { VersionLabel } from './VersionLabel';

function Row({ side, name, screens, shot, size, onPick }: { side: 'old' | 'new'; name: string; screens: Screen[]; shot: (id: string) => string; size: Size; onPick: (screen: string) => void }) {
  const stuckAt = screens.findIndex((s) => !s.reached[size]);
  return (
    <div className="flow-row">
      <p className="flow-name"><VersionLabel side={side} name={name} /> <span>{side === 'old' ? 'Old flow' : 'New flow'}</span></p>
      <ol className={`flow flow-${size}`} aria-label={side === 'old' ? 'Old flow' : 'New flow'}>
        {screens.map((s, i) => (
          <li key={s.id}>
            <Device kind={size} tone={!s.reached[size] && i === stuckAt ? 'bad' : undefined}>
            {s.reached[size] ? (
              <button type="button" className="flow-pick" onClick={() => onPick(s.id)} aria-label={`Open screen ${i + 1} on both: ${s.label}`}>
                <img src={shot(s.id)} width={SIZES[size].width} height={SIZES[size].height} loading="lazy" alt={`${name}, screen ${i + 1}: ${s.label}`} />
              </button>
            ) : (
              <div className="flow-blocked" style={{ aspectRatio: `${SIZES[size].width} / ${SIZES[size].height}` }}>
                <strong>{i === stuckAt ? 'Couldn’t get here' : 'Not reached'}</strong>
                {i === stuckAt && <span>Clicking stopped at “{screens[i - 1]?.label}”</span>}
              </div>
            )}
            </Device>
            <span className="flow-label"><b>{i + 1}</b> {s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Both flows as filmstrips, screen under screen. */
export function FlowStrip({ scenario, build, size, onPick }: { scenario: Scenario; build: { id: CandidateBuildId; label: string }; size: Size; onPick: (screen: string) => void }) {
  return (
    <div className="flow-strips">
      <Row side="old" name="Live today" screens={liveScreens(scenario)} shot={(id) => liveShot(scenario, size, id)} size={size} onPick={onPick} />
      <Row side="new" name={build.label} screens={nextScreens(build.id)} shot={(id) => nextShot(build.id, size, id)} size={size} onPick={onPick} />
      <p className="note">Pictures taken {formatTime(capturedAt)} by clicking through these same versions with a mouse. People who don’t use a mouse may do better or worse; step 3 finds out.</p>
    </div>
  );
}
