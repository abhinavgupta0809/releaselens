import { checkState } from '@releaselens/analysis/plain-english';
import type { ProfilePair, Review, Run } from '@releaselens/contracts';
import { candidateLabel, PROFILE_PLAIN, profileName } from '../labels';
import { decisionOf, type Problem, summaryOf, verdictOf } from '../problems';
import { CopyButton } from './CopyButton';
import { Icon, type IconName } from './Icon';
import { VersionLabel } from './VersionLabel';

const PERSON: Partial<Record<ProfilePair['profileId'], IconName>> = { standard: 'mouse', small_screen: 'phone', reflow320: 'phone', keyboard: 'keyboard', pointer_cancel: 'slip', double_press: 'twice', zoom300: 'zoom', zoom400: 'zoom' };

function Cell({ pair, side, problem }: { pair: ProfilePair; side: 'old' | 'new'; problem: Problem | undefined }) {
  const state = checkState(pair);
  const ok = (words: string) => <td className="can"><Icon name="check" size={17} /> {words}</td>;
  if (state === 'not_supported') return <td className="cant-say"><Icon name="minus" size={17} /> Not tested</td>;
  if (state === 'couldnt_run' || state === 'needs_look') return <td className="cant-say"><Icon name="question" size={17} /> {state === 'needs_look' ? 'Needs a look' : 'No result'}</td>;
  const [good, bad] = pair.profileId === 'pointer_cancel' ? ['Can take it back', 'Can’t take it back'] : pair.profileId === 'double_press' ? ['Counts once', 'Counts twice'] : ['Can finish', 'Can’t finish'];
  const broken = side === 'new' ? state !== 'passed' : state === 'already_broken' || (state === 'passed' && pair.baseline?.outcome !== 'completed');
  if (!broken) return ok(good!);
  return <td className="cannot"><Icon name="cross" size={17} /> {bad}{side === 'new' && problem && <span>{problem.where.replace(/ \(.*\)$/, '')}</span>}</td>;
}

/** The answer first: is there a new problem, who is affected, and what still needs deciding. */
export function ResultSummary({ run, problems, reviews }: { run: Run; problems: Problem[]; reviews: Review[] }) {
  const v = verdictOf(run, problems);
  const decidable = problems.filter((p) => p.findings.length > 0);
  const decisions = decidable.map((p) => decisionOf(reviews.find((r) => p.findings.some((f) => f.id === r.findingId)) ?? null) ?? (reviews.some((r) => p.findings.some((f) => f.id === r.findingId)) ? { label: 'Saved' } : null));
  const open = decisions.filter((d) => !d).length;
  return (
    <section className={`result result-${v.tone}`} aria-labelledby="result-headline">
      <p className="result-label"><Icon name={v.tone === 'bad' ? 'cross' : v.tone === 'ok' ? 'check' : 'question'} size={18} /> {v.label}</p>
      <h1 id="result-headline">{v.headline}</h1>
      <table className="who-table">
        <caption>Who can do it, before and after</caption>
        <thead><tr><th scope="col">Person</th><th scope="col"><VersionLabel side="old" name="Live today" /></th><th scope="col"><VersionLabel side="new" name={candidateLabel(run).replace(/^.* · /, '')} /></th></tr></thead>
        <tbody>
          {run.pairs.map((p) => (
            <tr key={p.profileId}>
              <th scope="row"><div className="who-person"><Icon name={PERSON[p.profileId] ?? 'person'} size={22} /><span><strong>{profileName(p)}</strong>{PROFILE_PLAIN[p.profileId] && <span>{PROFILE_PLAIN[p.profileId]!.hint}</span>}</span></div></th>
              <Cell pair={p} side="old" problem={undefined} />
              <Cell pair={p} side="new" problem={problems.find((x) => x.pairs.includes(p))} />
            </tr>
          ))}
        </tbody>
      </table>
      <div className="result-foot">
        {decidable.length > 0 && (
          <p className="result-decision">
            {open === 0 ? <><Icon name="check" size={16} /> Decided: {decisions.map((d) => d!.label).join('; ')}</> : <>{open === 1 ? '1 decision' : `${open} decisions`} waiting for you. <a href="#problem-1">Go to the problem</a></>}
          </p>
        )}
        <CopyButton text={() => summaryOf(run, problems, reviews)} label="Copy a summary" />
      </div>
    </section>
  );
}
