import type { ProfileId } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { type EvalSummary, publishedSummary, type Unseen, type UnseenCell, unseenOf } from '../evals';
import { PROFILE_PLAIN } from '../labels';

type Answer = {
  model: string; label: string; repeat: number; pass: boolean; shown: boolean; why: string[]; title: string | null; summary: string | null; category: string | null; impact: string | null;
  judge: null | { supported: boolean; problems: { text: string; verdict: string; reason: string }[] };
};
export type EvalSetFile = {
  files: { what: string; path: string; sha256: string }[]; labelStatus: string;
  cases: { id: string; build: string; app: string; label: string; profile: string; step: string; what: string; expected: { category: string; impact: string }; shots: { id: string; side: string; stage: string; step: string }[]; answers: Answer[] }[];
};
const loader = import.meta.glob<EvalSetFile>('../../../../eval/published/eval-set.json', { import: 'default' });
const shots = import.meta.glob<string>('../../../../eval/cases/demo-v2/*/artifacts/*.png', { eager: true, query: '?url', import: 'default' });
const unseenShots = import.meta.glob<string>('../../../../eval/results/*-unseen/shots/*.png', { eager: true, query: '?url', import: 'default' });
const endsWith = (files: Record<string, string>, end: string) => Object.entries(files).find(([k]) => k.endsWith(end))?.[1];

const person = (id: string) => PROFILE_PLAIN[id as ProfileId]?.name ?? id;
const REPO = 'https://github.com/abhinavgupta0809/releaselens/blob/feat/demo-scenarios/';
const CATEGORY: Record<string, string> = { task_blocker: 'stops the task', accessibility_change: 'accessibility change' };
const words = (e: { category: string | null; impact: string | null }) => [e.category && (CATEGORY[e.category] ?? e.category.replaceAll('_', ' ')), e.impact].filter(Boolean).join(', ');

const UNSEEN_STATE: Record<UnseenCell['verdict'], { icon: IconName; kind: string; text: (c: UnseenCell) => string }> = {
  right: { icon: 'check', kind: 'hit', text: (c) => (c.expected ? 'Caught' : 'Quiet') },
  missed: { icon: 'cross', kind: 'miss', text: () => 'Missed' },
  false_alarm: { icon: 'alert', kind: 'miss', text: () => 'False alarm' },
  unclear: { icon: 'question', kind: 'mixed', text: () => 'No clear answer' },
  mixed: { icon: 'question', kind: 'mixed', text: () => 'Answers differ' },
};

function UnseenSet({ u }: { u: Unseen }) {
  const [only, setOnly] = useState<'all' | 'wrong' | 'disputed'>('all');
  const wrong = (c: UnseenCell) => c.agreed && c.verdict !== 'right';
  const rows = u.rows.filter((r) => only === 'all' || r.cells.some((c) => (only === 'wrong' ? wrong(c) : !c.agreed)));
  return (
    <>
      <p className="note">
        An AI author wrote these from the live pages and a plain description of the seven checks, without reading our code or tests; a second AI then labelled them without seeing the first one’s answers. Both sets were locked on GitHub (commit {u.lockedCommit}) before any run. It wasn’t perfectly blind: the author’s session also showed it this project’s instructions file, which it says it didn’t use.
        {u.agreement && <> The two agreed on {u.agreement.same} of {u.agreement.of} checks. They’re the same AI model, so they share blind spots and that agreement is weak evidence.</>} No person has checked these labels yet.
      </p>
      <div className="segmented" role="group" aria-label="Which releases to show">
        {([['all', 'All'], ['wrong', 'Wrong or unclear'], ['disputed', 'Labellers disagreed']] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={only === id} onClick={() => setOnly(id)}>{label}</button>)}
      </div>
      {rows.length === 0 && <p className="note">None.</p>}
      {rows.map((r) => (
        <details key={r.id} className="case">
          <summary>
            <span><strong>{r.id} · {r.app}</strong> {r.summary}</span>
            <span className="case-tags">{r.cells.some(wrong) ? <span className="tag tag-warn">{r.cells.filter(wrong).length} wrong or unclear</span> : <span className="tag tag-ok">All scored checks right</span>}</span>
          </summary>
          <p><strong>Labeller’s reason:</strong> {r.why}</p>
          {r.shot && endsWith(unseenShots, `/${r.shot}`) && <img className="case-shot" src={endsWith(unseenShots, `/${r.shot}`)} alt={`${r.id} as the test saw it, with a mouse on a laptop`} loading="lazy" />}
          <div className="matrix-scroll" role="region" aria-label={`${r.id} checks, scrolls sideways`} tabIndex={0}>
            <table className="eval-grid">
              <thead><tr><th scope="col">Check</th><th scope="col">First label</th><th scope="col">Second label</th><th scope="col">What ReleaseLens said ({u.repeats} runs)</th><th scope="col">Scored as</th></tr></thead>
              <tbody>{r.cells.map((c) => {
                const st = UNSEEN_STATE[c.verdict];
                const said = c.runs.map((x) => (x.comparison === 'observed_regression' ? `broken (${x.step}: ${x.reason?.replaceAll('_', ' ')})` : x.comparison === 'no_detected_regression' ? 'fine' : `no clear answer${x.reason ? ` (${x.step}: ${x.reason.replaceAll('_', ' ')})` : ''}`));
                return <tr key={c.profile}><th scope="row">{person(c.profile)}</th><td>{c.expected ? 'Broken' : 'Fine'}</td><td>{c.second === null ? '–' : c.second ? 'Broken' : 'Fine'}</td><td>{[...new Set(said)].join('; ')}</td>
                  <td className={`ev-${c.agreed ? st.kind : 'none'}`}>{c.agreed ? <><Icon name={st.icon} size={14} /> {st.text(c)}</> : 'Not scored'}</td></tr>;
              })}</tbody>
            </table>
          </div>
        </details>
      ))}
    </>
  );
}

function OwnSet({ s }: { s: EvalSummary }) {
  return (
    <>
      <p className="note">We built these apps, planted the problems and wrote the answers, and some checks were built for the release they catch. One person wrote the labels: {s.labelStatus}.</p>
      {s.detection.grid.map((g) => (
        <details key={g.build} className="case">
          <summary><span><strong>{g.app} · {g.label}</strong> {g.description}</span><span className="case-tags"><span className="tag">{g.cells.some((c) => c.expected) ? `Broken in ${g.cells.filter((c) => c.expected).length} of ${g.cells.length} checks` : 'Harmless'}</span></span></summary>
          <table className="eval-grid">
            <thead><tr><th scope="col">Check</th><th scope="col">Our answer</th><th scope="col">What ReleaseLens said</th></tr></thead>
            <tbody>{g.cells.map((c) => <tr key={c.profile}><th scope="row">{person(c.profile)}</th><td>{c.expected ? 'Broken' : 'Fine'}</td><td>{c.flagged === 0 ? `Fine, ${c.runs} of ${c.runs} runs` : `Broken, ${c.flagged} of ${c.runs} runs`}</td></tr>)}</tbody>
          </table>
        </details>
      ))}
    </>
  );
}

function AnswerRow({ a }: { a: Answer }) {
  return (
    <details className="answer">
      <summary><Icon name={a.pass ? 'check' : 'cross'} size={15} /> <strong>{a.label}, try {a.repeat}:</strong> {a.pass ? 'right' : a.shown ? 'wrong' : 'withheld'}. <span>{a.title ?? 'No readable answer'}</span></summary>
      {a.summary && <blockquote>{a.summary}</blockquote>}
      <p>It said: {words(a) || 'nothing we could read'}.</p>
      {a.why.length > 0 && <><p>Why it didn’t pass:</p><ul>{a.why.map((w) => <li key={w}>{w}</li>)}</ul></>}
      <p className="note">
        {a.judge ? (a.judge.problems.length === 0 ? 'The AI judge found every claim supported.' : `The AI judge questioned ${a.judge.problems.length} ${a.judge.problems.length === 1 ? 'claim' : 'claims'}, listed below.`) : 'Not judged.'} The judge isn’t checked against people yet.
      </p>
      {a.judge && a.judge.problems.length > 0 && <ul>{a.judge.problems.map((x) => <li key={x.text}>“{x.text}” ({x.verdict.replace('_', ' ')}): {x.reason}</li>)}</ul>}
    </details>
  );
}

function AiCases({ file }: { file: EvalSetFile }) {
  return (
    <>
      <p className="note">Each case is one real failure: the screenshots and records the AI was given, our answer, and all five answers from each model. The AI never sees our answer.</p>
      {file.cases.map((c) => (
        <details key={c.id} className="case">
          <summary>
            <span><strong>{c.app} · {c.label}, {person(c.profile).toLowerCase()}</strong> Our answer: {words(c.expected)}</span>
            <span className="case-tags">{[...new Set(c.answers.map((a) => a.label))].map((m) => <span key={m} className="tag">{m}: {c.answers.filter((a) => a.label === m && a.pass).length} of {c.answers.filter((a) => a.label === m).length}</span>)}</span>
          </summary>
          <p><strong>What we planted:</strong> {c.what}</p>
          <div className="case-shots">{c.shots.map((x) => { const src = endsWith(shots, `/${c.id}/artifacts/${x.id}.png`); return src && <figure key={x.id}><img src={src} alt="" loading="lazy" /><figcaption>{x.side === 'baseline' ? 'Live today' : 'Next release'}, {x.stage === 'before' ? 'before the step' : x.stage === 'after' ? 'after the step' : 'where it stopped'}</figcaption></figure>; })}</div>
          {[...c.answers].sort((a, b) => a.label.localeCompare(b.label) || a.repeat - b.repeat).map((a) => <AnswerRow key={`${a.model}-${a.repeat}`} a={a} />)}
        </details>
      ))}
    </>
  );
}

const TABS = [['unseen', 'Releases it had never seen'], ['own', 'Releases we built'], ['ai', 'AI explanations']] as const;

export function EvalSet({ summary = publishedSummary, file: given = null, navigate }: { summary?: EvalSummary | null; file?: EvalSetFile | null; navigate: (path: string) => void }) {
  const [file, setFile] = useState<EvalSetFile | null>(given);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>(summary?.unseen ? 'unseen' : 'own');
  useEffect(() => { if (!given) void Object.values(loader)[0]?.().then(setFile); }, [given]);
  const count = { unseen: summary?.unseen?.rows.length ?? 0, own: summary?.detection.grid.length ?? 0, ai: file?.cases.length ?? 0 };
  const unseen = unseenOf(summary);
  return (
    <div className="evals">
      <nav className="crumbs" aria-label="Breadcrumb"><a href="/evals" onClick={(e) => { e.preventDefault(); navigate('/evals'); }}>How well it works</a></nav>
      <header className="report-head">
        <h1>The eval set</h1>
        <p className="lede">Every test, the answer we expected, and what came back. Open any of them and judge for yourself.{unseen && ` ${unseen.missed + unseen.falseAlarms + unseen.unclear} of the unseen checks came out wrong or unclear, and they’re all here.`}</p>
      </header>
      <div className="segmented" role="group" aria-label="Which set">
        {TABS.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label} ({count[id]})</button>)}
      </div>
      <section className="eval-panel" aria-label={TABS.find((t) => t[0] === tab)![1]}>
        {tab === 'unseen' && (summary?.unseen ? <UnseenSet u={summary.unseen} /> : <p className="note">Not run yet.</p>)}
        {tab === 'own' && (summary ? <OwnSet s={summary} /> : <p className="note">Nothing published yet.</p>)}
        {tab === 'ai' && (file ? <AiCases file={file} /> : <p role="status">Loading…</p>)}
      </section>
      {file && (
        <section className="eval-panel" aria-labelledby="files-title">
          <h2 id="files-title">The files behind this page</h2>
          <p className="note">The code at the end is each file’s SHA-256 fingerprint. If a file is edited, it changes. Check all of them, and recount every number, with <code>pnpm eval:verify</code>.</p>
          <ul className="plain-list">{file.files.map((f) => <li key={f.path}>{f.what}: <a href={`${REPO}${f.path}`} target="_blank" rel="noreferrer">{f.path}</a> <code>{f.sha256.slice(0, 12)}</code></li>)}</ul>
        </section>
      )}
    </div>
  );
}
