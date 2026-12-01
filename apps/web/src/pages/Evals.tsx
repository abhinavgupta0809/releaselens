import { useState } from 'react';
import { type EvalSummary, type GridRow, type ModelResult, publishedSummary } from '../evals';
import { Icon, type IconName } from '../components/Icon';
import { formatTime, PROFILE_PLAIN } from '../labels';
import type { ProfileId } from '@releaselens/contracts';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const profile = (id: string) => PROFILE_PLAIN[id as ProfileId]?.name ?? id;
const ROLE: Record<string, string> = { easy: 'broken, easy to see', hidden: 'broken, hidden', extra: 'broken, hidden', harmless: 'harmless change' };

function cellState(c: GridRow['cells'][number]): { icon: IconName; text: string; kind: string } {
  if (c.runs === 0) return { icon: 'minus', text: 'Not run', kind: 'none' };
  if (c.correct === c.runs) return c.expected ? { icon: 'check', text: 'Caught', kind: 'hit' } : { icon: 'minus', text: 'Quiet', kind: 'quiet' };
  if (c.correct > 0) return { icon: 'alert', text: `Right in ${c.correct} of ${c.runs}`, kind: 'mixed' };
  return c.expected ? { icon: 'cross', text: 'Missed', kind: 'miss' } : { icon: 'alert', text: 'False alarm', kind: 'miss' };
}

function DetectionPanel({ s }: { s: EvalSummary }) {
  const t = s.detection.totals;
  return (
    <section className="eval-panel" aria-labelledby="ev-detect">
      <h2 id="ev-detect">1. Did it catch the problems we planted?</h2>
      <p className="eval-big">{t.truePositive} of {t.positives} <span>broken checks caught</span> · {t.falsePositive} of {t.negatives} <span>false alarms</span></p>
      <p className="note">
        12 versions × {s.detection.profiles.length} conditions, each run {s.detection.grid[0]?.cells[0]?.runs ?? 0} times in real Chromium, with no AI. “Quiet” means nothing was wrong there and nothing was flagged.
        {t.unstable === 0 ? ' Every repeat gave the same answer.' : ` ${t.unstable} cells changed between repeats.`} The seven earlier test builds: {s.detection.earlier.totals.cellsAlwaysCorrect} of {s.detection.earlier.totals.cells} cells right every time.
      </p>
      <div className="matrix-scroll" role="region" aria-label="Detection grid, scrolls sideways" tabIndex={0}>
        <table className="eval-grid">
          <thead><tr><th scope="col">Version</th>{s.detection.profiles.map((p) => <th key={p} scope="col">{profile(p)}</th>)}</tr></thead>
          <tbody>
            {s.detection.grid.map((g) => (
              <tr key={g.build}>
                <th scope="row">{g.app} · {g.label}<span className="eval-role">{ROLE[g.role ?? ''] ?? ''}: {g.description}</span></th>
                {g.cells.map((c) => {
                  const st = cellState(c);
                  return <td key={c.profile} className={`ev-${st.kind}`}><span className="ev-icon"><Icon name={st.icon} size={14} /></span>{st.text}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function PixelPanel({ s }: { s: EvalSummary }) {
  const key = String(s.pixel.threshold);
  const broken = s.pixel.builds.filter((b) => b.hasProblem);
  const harmless = s.pixel.builds.filter((b) => !b.hasProblem);
  const count = (xs: typeof broken, f: (b: (typeof broken)[number]) => boolean) => xs.filter(f).length;
  // Builds with no visual change whose largest difference is on the page after submitting: the order number.
  const noise = broken.filter((b) => b.flagged[key] && b.role === 'extra' && /^(submit\/after|success)/.test(b.where ?? ''));
  if (s.pixel.builds.length === 0) return null;
  return (
    <section className="eval-panel" aria-labelledby="ev-pixel">
      <h2 id="ev-pixel">2. Is it better than just comparing screenshots?</h2>
      <div className="versus">
        {([['Comparing screenshots', (b: (typeof broken)[number]) => !!b.flagged[key]], ['ReleaseLens', (b: (typeof broken)[number]) => b.releaselensFlagged]] as const).map(([name, f]) => (
          <div key={name} className="versus-card">
            <h3>{name}</h3>
            <p><strong>{count(broken, f)} of {broken.length}</strong> broken versions flagged</p>
            <p><strong>{count(harmless, f)} of {harmless.length}</strong> harmless redesigns flagged by mistake</p>
            <ul className="chips">
              {s.pixel.builds.map((b) => {
                const good = f(b) === b.hasProblem;
                return <li key={b.build} className={good ? 'chip-good' : 'chip-bad'}><Icon name={good ? 'check' : 'cross'} size={13} /> {b.app} {b.label.replace('Next release ', '')}: {f(b) ? 'flagged' : 'not flagged'}</li>;
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="note">
        A basic pixel comparison of the same screenshots (more than {s.pixel.threshold * 100}% of pixels different), not a commercial tool. We chose which versions change visually, so this
        illustrates the difference; it doesn’t estimate real-world rates.{noise.length > 0 && ` ${noise.map((b) => `${b.app} ${b.label.replace('Next release ', '')}`).join(', ')} was flagged only because the simulated order number differs on the confirmation page, not because of the bug.`} At 0% it flags {count(s.pixel.builds, (b) => !!b.flagged['0'])} of {s.pixel.builds.length}, at 1% {count(s.pixel.builds, (b) => !!b.flagged['0.01'])}.
      </p>
    </section>
  );
}

function ModelRow({ m, s }: { m: ModelResult; s: EvalSummary }) {
  const [open, setOpen] = useState<string | null>(null);
  const rule = m.score?.rules.primary ?? null;
  if (!m.score || !rule) {
    return <article className="model-row"><h3>{m.label}</h3><p className="note">{m.ran ? 'Not enough finished tries to score.' : 'Not run: no API key was set for this provider.'}</p></article>;
  }
  const k = String(s.models.tries);
  const shown = m.score.tries.find((t) => `${t.caseId}|${t.repeat}` === open);
  const caseName = (id: string) => {
    const c = s.models.cases.find((x) => x.id === id);
    return c ? `${c.app} ${c.label.replace('Next release ', '')}, ${profile(c.profile).toLowerCase()}` : id;
  };
  return (
    <article className="model-row" aria-label={m.label}>
      <header>
        <h3>{m.label}</h3>
        <p className="model-numbers">
          <span><strong>{pct(rule.passHat[k]!.mean)}</strong> right all {k} times (pass^{k})</span>
          <span><strong>{pct(rule.passAt[k]!.mean)}</strong> right at least once (pass@{k})</span>
          <span><strong>{pct(rule.passRate.mean)}</strong> of single answers</span>
        </p>
      </header>
      <div className="dot-cases">
        {s.models.cases.map((c) => (
          <div key={c.id} className="dot-case">
            <span className="dot-label">{c.app} {c.label.replace('Next release ', '')}</span>
            <span className="dot-run">
              {Array.from({ length: s.models.tries }, (_, i) => {
                const t = m.score!.tries.find((x) => x.caseId === c.id && x.repeat === i + 1);
                if (!t) return <span key={i} className="try try-none" title="Not finished" />;
                const id = `${t.caseId}|${t.repeat}`;
                return t.pass.primary
                  ? <span key={i} className="try try-pass" role="img" aria-label={`Try ${i + 1}: passed`} />
                  : <button key={i} type="button" className="try try-fail" aria-expanded={open === id} aria-label={`${caseName(c.id)}, try ${i + 1}: failed. Show why`} onClick={() => setOpen(open === id ? null : id)} />;
              })}
            </span>
          </div>
        ))}
      </div>
      {shown && (
        <div className="why" role="status">
          <strong>{caseName(shown.caseId)}, try {shown.repeat}:</strong> {shown.status === 'valid' ? 'shown to the user, but it didn’t match our label.' : 'withheld from the user.'}
          <ul>{shown.why.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      {m.rescored?.rules.primary && m.rescored.withheld !== m.score.withheld && (
        <p className="strict-note">
          Same saved answers under the fixed checker: {m.rescored.withheld} withheld instead of {m.score.withheld}, right all {k} times {pct(m.rescored.rules.primary.passHat[k]!.mean)}.
          {' '}The numbers above were measured before the fix.
        </p>
      )}
      {m.score.withheldByUncertaintyRuleOnly > 0 && (
        <p className="strict-note">
          Our checker withheld {m.score.withheld} answers, {m.score.withheldByUncertaintyRuleOnly} of them only for naming a possible code cause while listing what it <em>doesn’t</em> know.
          {' '}Without that rule, right all {k} times would be {pct(m.score.rules.post_hoc_uncertainty!.passHat[k]!.mean)}. Worked out after seeing the results, so it’s a lead to follow, not a score.
        </p>
      )}
      <p className="note">
        pass^{k} 95% interval over cases: {pct(rule.passHat[k]!.low)}–{pct(rule.passHat[k]!.high)} ({m.score.cases} cases).
        {' '}Accepting “blocked” where a press went through or counted twice: {pct(m.score.rules.lenient_impact!.passHat[k]!.mean)}. Ignoring the too-many-observations rule: {pct(m.score.rules.ignore_length!.passHat[k]!.mean)}.
        {m.score.meanCostUsd !== null && <> About ${m.score.meanCostUsd.toFixed(4)} and {((m.score.p50Ms ?? 0) / 1000).toFixed(0)} s per answer.</>}
        {m.score.incompleteCases.length > 0 && <> Incomplete and left out: {m.score.incompleteCases.join(', ')}.</>}
        {m.infraErrors > 0 && <> {m.infraErrors} calls failed for infrastructure reasons and were not scored.</>}
      </p>
    </article>
  );
}

function ModelsPanel({ s }: { s: EvalSummary }) {
  const j = s.judge;
  return (
    <section className="eval-panel" aria-labelledby="ev-models">
      <h2 id="ev-models">3. Can you trust the AI’s explanation?</h2>
      <p className="note">
        Each model explained {s.models.cases.length} failures, {s.models.tries} separate times each. A dot is one answer: filled means our checker accepted it, its category and impact match our label, and it cites evidence.
        Select a hollow dot to see what went wrong. People see one answer, so <strong>right every time (pass^k)</strong> matters more than <strong>right at least once (pass@k)</strong>.
      </p>
      {s.checker && <p className="banner">Measured {s.checker.measuredWith}. {s.checker.note}</p>}
      {s.models.results.map((m) => <ModelRow key={m.model} m={m} s={s} />)}
      {s.earlierModels && (
        <p className="note">
          On {s.earlierModels.date}, on the apps’ earlier look and {s.earlierModels.cases} cases: {s.earlierModels.results.map((r) => `${r.label} ${pct(r.passAt)} right at least once, ${pct(r.passHat)} right all ${s.earlierModels!.tries} times`).join('; ')}.
          {' '}Different cases, so the difference isn’t a trend.
        </p>
      )}
      <div className="judge">
        <h3>A second opinion: LLM judge</h3>
        {!j ? <p className="note">Not run.</p> : (
          <>
            <p>
              <span className={`tag ${j.validated ? 'tag-ok' : 'tag-warn'}`}>{j.validated ? 'Validated against people' : 'Not validated'}</span>{' '}
              {j.model} checked each claim against the evidence. It failed {j.controlsFailed} of {j.controls} deliberately bad answers.{' '}
              {j.humanLabels > 0 ? `It agreed with ${pct(j.humanAgreement!)} of ${j.humanLabels} human labels.` : 'No human labels yet, so treat this as a hint.'}
            </p>
            <ul>
              {j.byModel.filter((m) => m.answers > 0).map((m) => (
                <li key={m.model}>{m.model}: {m.supported} of {m.answers} answers supported; {m.contradicted} of {m.claims} claims contradicted, {m.notVerifiable} not verifiable.</li>
              ))}
            </ul>
            {(j.contradictedTotal ?? 0) > 0 && (
              <p>
                {j.contradictedSlipOff} of the {j.contradictedTotal} contradicted claims are on slip-off cases. Our evidence there never says that a normal click followed the cancelled press, so the judge may be
                reading the old version’s success as a contradiction. A person needs to check these.
              </p>
            )}
            {(j.withheldJudged ?? 0) > 0 && <p>Of {j.withheldJudged} answers our checker withheld, the judge called {j.withheldSupported} supported by the evidence.</p>}
            <p className="note">The judge is a Claude model and some contestants are too, so it may favour them. It never decides pass or fail above.</p>
          </>
        )}
      </div>
      <p className="note">
        Earlier result for comparison: on {s.previousHaiku.date}, Haiku got {s.previousHaiku.passAt3} of {s.previousHaiku.cases} cases right at least once in {s.previousHaiku.tries} tries, and {s.previousHaiku.passHat3} of {s.previousHaiku.cases} right every time.
        {' '}Nine cases on apps we built can show large gaps, not rank close models. Labels: {s.labelStatus}.
      </p>
    </section>
  );
}

export function Evals({ summary = publishedSummary }: { summary?: EvalSummary | null }) {
  return (
    <div className="evals">
      <header className="report-head">
        <h1>How do we know it works?</h1>
        {summary && <p className="report-subject">Published {formatTime(summary.generatedAt)} from saved results at commit {summary.commit}. Saved measurements, not live.</p>}
      </header>
      {!summary ? <p className="note">No published results yet. Run <code>pnpm eval:publish</code>.</p> : (
        <>
          <DetectionPanel s={summary} />
          <PixelPanel s={summary} />
          <ModelsPanel s={summary} />
          <section className="eval-panel" aria-labelledby="ev-people">
            <h2 id="ev-people">4. Does it help people decide?</h2>
            {summary.pilot ? <ul>{summary.pilot.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="note">Pilot not run yet. Nothing is claimed here until it is.</p>}
          </section>
        </>
      )}
    </div>
  );
}
