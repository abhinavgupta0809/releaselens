import { useState } from 'react';
import { type EvalSummary, type GridRow, type ModelResult, publishedSummary, unseenOf } from '../evals';
import { Icon, type IconName } from '../components/Icon';
import { formatTime, PROFILE_PLAIN } from '../labels';
import { percentRange } from '../stats';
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

/** One count per check, however many times it was repeated. */
function ownCells(s: EvalSummary) {
  const cells = s.detection.grid.flatMap((g) => g.cells).filter((c) => c.runs > 0);
  const broken = cells.filter((c) => c.expected);
  const fine = cells.filter((c) => !c.expected);
  return { broken: broken.length, caught: broken.filter((c) => c.flagged === c.runs).length, fine: fine.length, alarms: fine.filter((c) => c.flagged > 0).length };
}

/** What each kind of evidence can and can't tell you, strongest claim last. */
function TrustPanel({ s, navigate }: { s: EvalSummary; navigate?: (path: string) => void }) {
  const own = ownCells(s);
  const u = unseenOf(s);
  const releases = s.detection.grid.filter((g) => g.cells.some((c) => c.expected));
  const found = releases.filter((g) => g.cells.some((c) => c.expected && c.flagged === c.runs)).length;
  return (
    <section className="eval-panel" aria-labelledby="ev-trust">
      <h2 id="ev-trust">How far should you trust it?</h2>
      <div className="matrix-scroll" role="region" aria-label="Accuracy by kind of release, scrolls sideways" tabIndex={0}>
        <table className="eval-grid trust-table">
          <thead><tr><th scope="col">Tested on</th><th scope="col">Broken checks caught</th><th scope="col">False alarms</th><th scope="col">No clear answer</th><th scope="col">What it tells you</th></tr></thead>
          <tbody>
            <tr>
              <th scope="row">Releases we built</th>
              <td><strong>{own.caught} of {own.broken}</strong></td><td><strong>{own.alarms} of {own.fine}</strong></td><td>0</td>
              <td>It does what we built it to do. It found {found} of {releases.length} broken releases; with so few, the true rate could be {percentRange(found, releases.length)}. Not evidence about other sites.</td>
            </tr>
            <tr>
              <th scope="row">Releases it had never seen</th>
              {u ? <>
                <td><strong>{u.caught} of {u.broken}</strong><span className="eval-role">{u.missed} missed, {u.unclearBroken} unclear; likely range {percentRange(u.caught, u.broken)}</span></td>
                <td><strong>{u.falseAlarms} of {u.fine}</strong><span className="eval-role">likely range {percentRange(u.falseAlarms, u.fine)}</span></td>
                <td>{u.unclear}<span className="eval-role">{u.unclearBroken} on broken checks, {u.unclearFine} on fine ones</span></td>
                <td>The fairest number we have, and far lower: {u.releases} releases by an author who didn’t read our code, locked before running. It found a problem in {u.foundReleases} of {u.brokenReleases} broken releases and stayed quiet on {u.quietReleases} of {u.harmlessReleases} harmless ones. Still our three small apps, labelled only by AIs, and checks in one release rise and fall together, so the true range is wider.</td>
              </> : <td colSpan={4}>Not run yet.</td>}
            </tr>
            <tr><th scope="row">Real websites</th><td colSpan={3}>Not measured</td><td>We don’t know. Nothing here says how it does on yours.</td></tr>
            <tr><th scope="row">Real people</th><td colSpan={3}>Not measured</td><td>No pilot user yet, and nobody with a disability has tested it.</td></tr>
          </tbody>
        </table>
      </div>
      {s.unseen?.causes && (
        <>
          <h3>Why it got {u!.missed + u!.falseAlarms + u!.unclear} of the unseen checks wrong or unclear</h3>
          <div className="matrix-scroll" role="region" aria-label="Reasons, scrolls sideways" tabIndex={0}>
            <table className="eval-grid trust-table">
              <thead><tr><th scope="col">Result</th><th scope="col">Checks</th><th scope="col">Whose fault</th><th scope="col">What happened, and how we know</th></tr></thead>
              <tbody>{s.unseen.causes.map((c) => (
                <tr key={c.ids.join()}><th scope="row">{c.verdict === 'missed' ? 'Missed' : c.verdict === 'false_alarm' ? 'False alarm' : 'No clear answer'}</th><td>{c.checks}</td><td>{c.whose}</td><td>{c.what}<span className="eval-role">{c.checked} Releases {c.ids.join(', ')}.</span></td></tr>
              ))}</tbody>
            </table>
          </div>
          <p className="note">Written after scoring. Nothing was changed to improve the score, and once we fix any of these, this set is no longer unseen.</p>
        </>
      )}
      <p className="actions"><a className="button" href="/evals/set" onClick={(e) => { if (!navigate) return; e.preventDefault(); navigate('/evals/set'); }}>Open the eval set <Icon name="right" /></a></p>
    </section>
  );
}

function DetectionPanel({ s }: { s: EvalSummary }) {
  const t = s.detection.totals;
  const own = ownCells(s);
  return (
    <section className="eval-panel" aria-labelledby="ev-detect">
      <h2 id="ev-detect">1. Did it catch the problems we planted?</h2>
      <p className="eval-big">{own.caught} of {own.broken} <span>broken checks caught</span> · {own.alarms} of {own.fine} <span>false alarms</span></p>
      <p className="note">
        {s.detection.grid.length} versions × {s.detection.profiles.length} conditions, each run {s.detection.grid[0]?.cells[0]?.runs ?? 0} times in real Chromium, with no AI. Counting every repeat, that is {t.truePositive} of {t.positives} and {t.falsePositive} of {t.negatives}; repeats show the answer is steady, not that it is right more often. “Quiet” means nothing was wrong there and nothing was flagged.
        {t.unstable === 0 ? ' Every repeat gave the same answer.' : ` ${t.unstable} cells changed between repeats.`} The seven earlier test builds: {s.detection.earlier.totals.cellsAlwaysCorrect} of {s.detection.earlier.totals.cells} cells right every time.
      </p>
      <div className="matrix-scroll" role="region" aria-label="Detection grid, scrolls sideways" tabIndex={0}>
        <table className="eval-grid">
          <thead><tr><th scope="col">Version</th>{s.detection.profiles.map((p) => <th key={p} scope="col">{profile(p)}</th>)}</tr></thead>
          <tbody>
            {s.detection.grid.map((g) => (
              <tr key={g.build}>
                <th scope="row">{g.app} · {g.label}<span className="eval-role">{ROLE[g.role ?? ''] ?? (g.cells.some((c) => c.expected) ? 'broken' : 'harmless change')}: {g.description}</span></th>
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
        {' '}{s.models.cases.length} cases on apps we built can show large gaps, not rank close models. Labels: {s.labelStatus}.
      </p>
    </section>
  );
}

export function Evals({ summary = publishedSummary, navigate }: { summary?: EvalSummary | null; navigate?: (path: string) => void }) {
  return (
    <div className="evals">
      <header className="report-head">
        <h1>How do we know it works?</h1>
        {summary && <p className="report-subject">Published {formatTime(summary.generatedAt)} from saved results at commit {summary.commit}. Saved measurements, not live.</p>}
      </header>
      {!summary ? <p className="note">No published results yet. Run <code>pnpm eval:publish</code>.</p> : (
        <>
          <TrustPanel s={summary} navigate={navigate} />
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
