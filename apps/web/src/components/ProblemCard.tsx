import type { Review, Run } from '@releaselens/contracts';
import { useMemo, useState } from 'react';
import { evidenceLabels, PROFILE_PLAIN, profileName } from '../labels';
import { type Problem, stepsToSee, ticketOf } from '../problems';
import { CopyButton } from './CopyButton';
import { ExplanationPanel } from './ExplanationPanel';
import { HowTested, TrackRecord } from './HowTested';
import { Recorded } from './Recorded';
import { ReplayOrTry } from './ReplayOrTry';
import { ReviewPanel } from './ReviewPanel';

/** Everything a product manager needs about one problem, in the order they ask for it. */
export function ProblemCard({ run, problem: p, n, reviews, onSaved, navigate }: {
  run: Run; problem: Problem; n: number; reviews: Review[]; onSaved: (r: Review[]) => void; navigate: (path: string) => void;
}) {
  const [at, setAt] = useState(0);
  const labels = useMemo(() => evidenceLabels(run), [run]);
  const pair = p.pairs[Math.min(at, p.pairs.length - 1)]!;
  const finding = p.findings.find((f) => f.profileId === pair.profileId);
  const id = `problem-${n}`;
  return (
    <article className={`problem${p.isNew ? '' : ' problem-old'}`} aria-labelledby={id}>
      <header className="problem-head">
        <h2 id={id}><span className="problem-n">{n}</span> {p.title}</h2>
        <span className="severity">{p.severity}</span>
      </header>
      <p className="problem-impact">{p.impact}</p>

      <dl className="facts">
        <div><dt>Where</dt><dd>{p.where}</dd></div>
        <div><dt>Who</dt><dd>{p.pairs.map((x) => PROFILE_PLAIN[x.profileId]?.name ?? profileName(x)).join(', ')}</dd></div>
        <div><dt>Should happen</dt><dd>{p.expected}</dd></div>
        <div><dt>What happens</dt><dd className="bad">{p.actual}</dd></div>
      </dl>

      <section aria-label="See the problem">
        <div className="problem-bar">
          <h3>See it</h3>
          {p.pairs.length > 1 && (
            <div className="segmented" role="group" aria-label="See it as">
              {p.pairs.map((x, i) => <button key={x.profileId} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{PROFILE_PLAIN[x.profileId]?.name ?? profileName(x)}</button>)}
            </div>
          )}
        </div>
        {pair.baseline && pair.candidate && <ReplayOrTry key={pair.profileId} run={run} pair={pair} />}
      </section>

      <Recorded key={`rec-${pair.profileId}`} run={run} pair={pair} stepId={p.stepId} />

      <div className="problem-two">
        <section aria-label="Check it yourself">
          <h3>Check it yourself</h3>
          <ol className="repro">{stepsToSee(run, p, pair).map((s) => <li key={s}>{s}</li>)}</ol>
          <CopyButton text={() => ticketOf(run, p)} label="Copy as a ticket" />
        </section>
        <section aria-label="In other words">
          <h3>{finding && ['live_ai', 'saved_ai'].includes(finding.explanation.provenance) ? 'What the AI adds' : 'AI explanation'}</h3>
          {p.findings.length > 1 && (
            <ul className="ai-states">
              {p.findings.map((f) => {
                const how = ['live_ai', 'saved_ai'].includes(f.explanation.provenance) ? 'shown' : f.explanation.status === 'invalid' ? 'withheld by our checker' : 'none';
                return <li key={f.id} className={how === 'withheld by our checker' ? 'ai-withheld' : undefined}><strong>{PROFILE_PLAIN[f.profileId]?.name ?? f.profileId}:</strong> {how}</li>;
              })}
            </ul>
          )}
          {!finding ? <p className="note">None was prepared for this one.</p>
            : finding.explanation.provenance === 'deterministic' ? (
              <>
                <p className="note">No AI was used, because no key is set. Everything else on this page comes from the browser test and doesn’t need it.</p>
                <details className="fold"><summary>The recorded evidence in one paragraph</summary><ExplanationPanel explanation={finding.explanation} evidenceLabels={labels} /></details>
              </>
            ) : <ExplanationPanel explanation={finding.explanation} evidenceLabels={labels} />}
        </section>
      </div>

      {p.findings.length > 0 && <ReviewPanel findings={p.findings} reviews={reviews} onSaved={onSaved} />}

      <section aria-label="How this answer was made">
        <div className="trust"><HowTested run={run} pair={pair} finding={finding} /><TrackRecord run={run} pair={pair} finding={finding} navigate={navigate} /></div>
      </section>
    </article>
  );
}
