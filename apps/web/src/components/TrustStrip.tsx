import { checkState } from '@releaselens/analysis/plain-english';
import type { Run } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { repeatsOf } from '../details';
import { publishedSummary, unseenOf } from '../evals';
import { PROFILE_PLAIN, profileName } from '../labels';
import { percentRange } from '../stats';
import { keyFor } from '../trust';
import { Icon } from './Icon';

/** Why to believe this result, or not, before reading the details. */
export function TrustStrip({ run, navigate }: { run: Run; navigate: (path: string) => void }) {
  const [others, setOthers] = useState<Run[] | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let gone = false;
    api.listAllRuns().then((r) => { if (!gone) setOthers(r.runs); }).catch(() => { if (!gone) setOthers([]); });
    return () => { gone = true; };
  }, [run.id]);

  const link = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };
  const attempts = run.pairs.flatMap((p) => [p.baseline, p.candidate]).filter((a) => a !== null);
  const steps = attempts.reduce((n, a) => n + a.steps.filter((s) => s.status !== 'not_executed').length, 0);
  const browser = attempts.map((a) => a.measurements?.browserVersion).find(Boolean);
  const repeat = others && repeatsOf(run, others);
  const key = run.request.target === 'custom' ? null : keyFor(publishedSummary, run.request.candidateBuild);
  const matches = key ? run.pairs.flatMap((p) => { const expected = key[p.profileId]; return expected === undefined || p.comparison === null ? [] : [{ p, expected, ok: checkState(p) === (expected ? 'new_problem' : 'passed') }]; }) : [];
  const unseen = unseenOf(publishedSummary);
  const ai = run.findings.map((f) => f.explanation);
  const withheld = ai.filter((e) => e.provenance === 'unavailable').length;
  const wrote = ai.filter((e) => e.provenance === 'live_ai' || e.provenance === 'saved_ai').length;

  return (
    <section className="trust-strip" aria-labelledby="trust-title">
      <div className="trust-strip-head"><h2 id="trust-title">Can you trust this result?</h2><a href="/evals/set" onClick={link('/evals/set')}>Open the eval set <Icon name="right" size={16} /></a></div>
      <dl>
        <div><dt><Icon name="laptop" /> What was run</dt><dd>{attempts.length} tries of the whole task{browser ? ` in Chromium ${browser.split('.')[0]}` : ''}, {steps} steps and {run.artifacts.length} screenshots. <strong>No AI decides pass or fail.</strong></dd></div>
        <div>
          <dt><Icon name="restart" /> Same answer twice?</dt>
          <dd>{repeat === null ? 'Looking at earlier runs…'
            : repeat.runs === 0 ? <>This is the only run of it here. <strong>Run it again</strong> to see if the answer holds.</>
              : repeat.agree === repeat.runs ? <><strong>Yes.</strong> {repeat.runs === 1 ? 'The earlier run' : `All ${repeat.runs} earlier runs`} under this release’s name gave the same answer on every check both tried. The release may have been edited in between.</>
                : <><strong>Not every time.</strong> {repeat.agree} of {repeat.runs} earlier runs agree. {repeat.differing.map((d) => `${PROFILE_PLAIN[d.profileId]?.name ?? d.profileId}: same in ${d.same} of ${d.of}`).join('; ')}.</>}</dd>
        </div>
        <div>
          <dt><Icon name="check" /> Against the answer key</dt>
          <dd>
            {!key ? 'We don’t have a known answer for this one, so nothing here proves it right. Check the problem yourself below.'
              : !shown ? <><button type="button" className="secondary" onClick={() => setShown(true)}>Show the answer key</button> Decide first if you don’t want it to sway you.</>
                : <><strong>{matches.filter((m) => m.ok).length} of {matches.length} checks match.</strong> We built this release and knew the answer, so a match is expected.</>}
          </dd>
        </div>
        <div>
          <dt><Icon name="question" /> On releases it had never seen</dt>
          <dd>{!unseen ? 'Not measured yet.' : <><strong>Much weaker.</strong> It caught {unseen.caught} of {unseen.broken} broken checks (likely range {percentRange(unseen.caught, unseen.broken)}), missed {unseen.missed} and couldn’t say on {unseen.unclearBroken}. On {unseen.fine} fine checks it raised {unseen.falseAlarms} false alarms. So a quiet result doesn’t mean nothing is broken, and a problem needs your own check. <a href="/evals" onClick={link('/evals')}>What it got wrong</a></>}</dd>
        </div>
        <div><dt><Icon name="dots" /> The AI’s words</dt><dd>{ai.length === 0 ? 'None: nothing new failed, so no AI was asked.' : wrote + withheld === 0 ? 'No AI was used for this run.' : <>{wrote} shown, {withheld} not shown. <strong>They are the weakest part</strong> of this page, so read the recordings first.</>}</dd></div>
      </dl>
      {shown && key && (
        <table className="recorded-table key-table">
          <caption>The answer key for this release, written by us when we built it</caption>
          <thead><tr><th scope="col">Check</th><th scope="col">Answer key</th><th scope="col">This run</th><th scope="col">Match</th></tr></thead>
          <tbody>{matches.map(({ p, expected, ok }) => <tr key={p.profileId}><th scope="row">{profileName(p)}</th><td>{expected ? 'Broken' : 'Fine'}</td><td>{checkState(p) === 'new_problem' ? 'Broken' : checkState(p) === 'passed' ? 'Fine' : 'No clear answer'}</td><td><Icon name={ok ? 'check' : 'cross'} size={15} /> {ok ? 'Yes' : 'No'}</td></tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
