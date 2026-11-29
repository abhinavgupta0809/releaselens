import type { Finding, ProfilePair, Run } from '@releaselens/contracts';
import { publishedSummary } from '../evals';
import { profileName } from '../labels';
import { checkerRules, trackRecord } from '../trust';
import { Icon } from './Icon';

/** The chain behind one result: who did what, and how it was checked. */
export function HowTested({ run, pair, finding }: { run: Run; pair: ProfilePair; finding: Finding | undefined }) {
  const e = finding?.explanation ?? null;
  const rules = e ? checkerRules(e) : null;
  const shots = run.artifacts.filter((a) => a.profileId === pair.profileId).length;
  const stepsRun = [pair.baseline, pair.candidate].reduce((n, a) => n + (a?.steps.filter((s) => s.status !== 'not_executed').length ?? 0), 0);
  const passed = rules?.filter((r) => r.state === 'ok').length ?? 0;
  const withheld = e?.provenance === 'unavailable' && e.status === 'invalid';
  const ai = !e ? 'Not needed: nothing new failed.'
    : e.provenance === 'live_ai' || e.provenance === 'saved_ai' ? `${e.model ?? 'The AI'} wrote ${e.analysis?.observations.length ?? 0} observations from this evidence.${e.provenance === 'saved_ai' ? ' (Saved from an earlier run.)' : ''}`
      : withheld ? `${e.model ?? 'The AI'} wrote an answer.`
        : e.provenance === 'deterministic' ? 'No AI was used: no key is set. You see a plain summary instead.'
          : 'The AI could not be reached.';
  return (
    <section className="chain" aria-label="How this was tested">
      <h4>How this was tested</h4>
      <ol>
        <li><span className="chain-icon"><Icon name="person" size={20} /></span><strong>A real browser tried both</strong><span>{stepsRun} steps as “{profileName(pair)}”, {shots} screenshots. No AI here.</span></li>
        <li><span className="chain-icon"><Icon name="code" size={20} /></span><strong>Fixed rules compared them</strong><span>{pair.comparison === 'observed_regression' ? 'Worked on live today, didn’t on the next release.' : 'No new problem.'} No AI here either.</span></li>
        <li><span className="chain-icon"><Icon name="dots" size={20} /></span><strong>AI explained it</strong><span>{ai} It can’t change the result.</span></li>
        <li className={withheld ? 'chain-bad' : undefined}>
          <span className="chain-icon"><Icon name={withheld ? 'cross' : 'check'} size={20} /></span><strong>A checker read the AI’s answer</strong>
          <span>{rules ? (withheld ? `Withheld. It failed: ${rules.filter((r) => r.state === 'failed').map((r) => r.name.charAt(0).toLowerCase() + r.name.slice(1)).join('; ')}.` : `${passed} of ${rules.length} rules passed.`) : 'Nothing to check.'}</span>
          {rules && (
            <ul className="rules">
              {rules.map((r) => <li key={r.name} className={`rule-${r.state}`}><Icon name={r.state === 'ok' ? 'check' : r.state === 'failed' ? 'cross' : 'minus'} size={14} /> {r.name}{r.state === 'not_checked' && ' (not reached)'}</li>)}
            </ul>
          )}
        </li>
        <li><span className="chain-icon"><Icon name="person" size={20} /></span><strong>You decide</strong><span>Below. Your decision is kept apart from the AI’s words.</span></li>
      </ol>
    </section>
  );
}

const Bar = ({ n, d, label, bad }: { n: number; d: number; label: string; bad?: boolean }) => (
  <div className="bar-row">
    <span className="bar-label">{label}</span>
    <span className={`bar${bad ? ' bar-bad' : ''}`} role="img" aria-label={`${n} of ${d}`}><span style={{ width: `${d ? (n / d) * 100 : 0}%` }} /></span>
    <span className="bar-value">{n} of {d}</span>
  </div>
);

/** How often this kind of check, and the AI on it, was right when we knew the answer. */
export function TrackRecord({ run, pair, finding, navigate }: { run: Run; pair: ProfilePair; finding: Finding | undefined; navigate?: (path: string) => void }) {
  const build = run.request.target === 'custom' ? null : run.request.candidateBuild;
  const t = trackRecord(publishedSummary, pair.profileId, build, finding?.explanation.model ?? 'claude-haiku-5-5');
  return (
    <section className="track" aria-label="How far to trust this">
      <h4>How far to trust this</h4>
      {!t ? <p className="note">We have no evaluation for this kind of check yet.</p> : (
        <>
          <p>We ran “{profileName(pair)}” on releases where we already knew the answer:</p>
          <Bar n={t.caught} d={t.broken} label="Broken ones it caught" />
          <Bar n={t.falseAlarms} d={t.fine} label="False alarms on fine ones" bad />
          {t.aiTries > 0 && <Bar n={t.aiRight} d={t.aiTries} label={`${t.aiModel} explanations accepted and right`} />}
          <p className="note">
            {t.inSet ? 'This release was one of them, so expect it to do well here. ' : ''}We built the apps and planted the problems, and one person wrote the labels, so this is not a rate for other websites.
            {t.aiTries > 0 && ' AI numbers were measured before a checker fix.'}{' '}
            <a href="/evals" onClick={(ev) => { if (!navigate) return; ev.preventDefault(); navigate('/evals'); }}>See every result</a>
          </p>
        </>
      )}
    </section>
  );
}
