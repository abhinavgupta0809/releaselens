import type { ProfileId, ProfilePair, Run } from '@releaselens/contracts';
import { useState } from 'react';
import { findRelease, screenOfStep, type Size } from '../prototypes';
import { buildReplay } from '../replay';
import { PrototypePair } from './Prototype';
import { Replay } from './Replay';

const HOW: Partial<Record<ProfileId, string>> = {
  standard: 'Click the same button on both.',
  small_screen: 'Tap the same button on both.',
  keyboard: 'Click once inside a screen, then use only Tab and Enter on both.',
  pointer_cancel: 'Press the button, keep holding, slide off it and let go. Do it on both.',
};

/** The test's own screenshots, or the same versions to click through. Never mixed: one is evidence, the other is for trying. */
export function ReplayOrTry({ run, pair }: { run: Run; pair: ProfilePair }) {
  const [mode, setMode] = useState<'saw' | 'try'>('saw');
  const release = run.request.target === 'custom' ? null : findRelease(run.request.candidateBuild);
  if (!release) return <Replay run={run} pair={pair} />;
  const { stop } = buildReplay(run, pair);
  const size: Size = pair.profileId === 'small_screen' ? 'phone' : 'laptop';
  return (
    <>
      <div className="segmented replay-switch" role="group" aria-label="What to show">
        <button type="button" aria-pressed={mode === 'saw'} onClick={() => setMode('saw')}>What the test saw</button>
        <button type="button" aria-pressed={mode === 'try'} onClick={() => setMode('try')}>Click through it yourself</button>
      </div>
      {mode === 'saw' ? <Replay run={run} pair={pair} /> : (
        <div className="replay">
          <p className="replay-step"><strong>Your turn.</strong> {HOW[pair.profileId] ?? 'Try the same task on both.'}</p>
          <PrototypePair scenario={release.scenario} build={release.build} size={size} start={stop ? screenOfStep(release.scenario.id, stop.stepId) : 'start'} />
          <p className="note">Clickable HTML/CSS copies of the two versions, opened where the test stopped. Nothing you do here changes the recorded result.</p>
        </div>
      )}
    </>
  );
}
