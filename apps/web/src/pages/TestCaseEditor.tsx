import {
  checkDraft, type DraftProblem, draftFromFlow, type Step, STEP_KIND_LABEL, type TestCaseDraft, type TestCaseView,
} from '@releaselens/contracts';
import { useEffect, useMemo, useState } from 'react';
import { formatTime } from '../labels';
import { runLink, testCaseApi, TestCaseRequestError } from '../test-cases/api';
import { KINDS, newStep, nextStepId, StepEditor } from '../test-cases/StepEditor';
import '../test-cases.css';

const EMPTY_DRAFT: TestCaseDraft = { name: '', task: '', fixtureRef: 'my-app', steps: [newStep('navigate', 'step-1')] };

type Props = { navigate: (path: string) => void; id?: string; search: string };

const fieldProblems = (problems: DraftProblem[], field: string) => problems.filter((p) => p.field === field);

function Problem({ problems, field }: { problems: DraftProblem[]; field: string }) {
  const mine = fieldProblems(problems, field);
  return mine.length ? <p className="tc-problem" role="alert">{mine.map((p) => p.message).join(' ')}</p> : null;
}

export function TestCaseEditor({ navigate, id, search }: Props) {
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const requestedVersion = Number(params.get('version')) || null;
  const copyFrom = params.get('from');

  const [view, setView] = useState<TestCaseView | null>(null);
  const [draft, setDraft] = useState<TestCaseDraft>(EMPTY_DRAFT);
  const [dirty, setDirty] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [serverProblems, setServerProblems] = useState<DraftProblem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(id || copyFrom));

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setSavedNote(null);
    setDirty(false);
    setAttempted(false);
    setServerProblems([]);
    if (!id && !copyFrom) {
      setView(null);
      setDraft(EMPTY_DRAFT);
      setLoading(false);
      return;
    }
    setLoading(true);
    testCaseApi.get((id ?? copyFrom)!)
      .then((v) => {
        if (cancelled) return;
        const shown = (id && requestedVersion && v.versions.find((x) => x.version === requestedVersion)) || v.versions[v.versions.length - 1]!;
        if (id) {
          setView(v);
          setDraft(draftFromFlow(shown.flow));
        } else {
          setView(null);
          setDraft({ ...draftFromFlow(shown.flow), name: `Copy of ${shown.flow.name}` });
          setDirty(true);
        }
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [id, copyFrom, requestedVersion]);

  const latest = view?.versions[view.versions.length - 1];
  const shown = view && (view.versions.find((v) => v.version === requestedVersion) ?? latest);
  const builtin = view?.source === 'builtin';
  const oldVersion = Boolean(view && shown && latest && shown.version !== latest.version);
  const readOnly = builtin || oldVersion;

  const checked = useMemo(() => checkDraft(draft), [draft]);
  const localProblems = checked.ok ? [] : checked.problems;
  const problems = attempted ? (localProblems.length ? localProblems : serverProblems) : [];

  const update = (next: TestCaseDraft) => {
    setDraft(next);
    setDirty(true);
    setSavedNote(null);
    setServerProblems([]);
  };
  const setStep = (i: number, s: Step) => update({ ...draft, steps: draft.steps.map((x, j) => (j === i ? s : x)) });
  const moveStep = (i: number, delta: -1 | 1) => {
    const steps = [...draft.steps];
    const [s] = steps.splice(i, 1);
    steps.splice(i + delta, 0, s!);
    update({ ...draft, steps });
  };
  const deleteStep = (i: number) => update({ ...draft, steps: draft.steps.filter((_, j) => j !== i) });
  const addStep = (kind: Step['type']) => update({ ...draft, steps: [...draft.steps, newStep(kind, nextStepId(draft.steps))] });

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setAttempted(true);
    setError(null);
    if (!checked.ok) return;
    setSaving(true);
    try {
      if (!view) {
        const created = await testCaseApi.create(checked.draft);
        navigate(`/test-cases/${created.testCaseId}`);
        return;
      }
      const saved = await testCaseApi.saveVersion(view.id, latest!.version, checked.draft);
      setView({ ...view, versions: [...view.versions, saved] });
      setDraft(draftFromFlow(saved.flow));
      setDirty(false);
      setAttempted(false);
      setSavedNote(`Saved as version ${saved.version}. Version ${latest!.version} is kept unchanged, and runs that used it still point at it.`);
    } catch (e) {
      if (e instanceof TestCaseRequestError && e.problems.length) setServerProblems(e.problems);
      setError(e instanceof Error ? e.message : 'Could not save the test case.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="note">Loading test case…</p>;
  if (id && !view) return <><p className="error" role="alert">{error ?? 'Test case not found.'}</p><a href="/test-cases" onClick={(e) => { e.preventDefault(); navigate('/test-cases'); }}>Back to test cases</a></>;

  const previewFlow = {
    schemaVersion: 1,
    id: view ? `${view.id}-v${readOnly ? shown!.version : latest!.version + (dirty ? 1 : 0)}` : '(assigned when saved)',
    ...draft,
  };
  const canRun = Boolean(view && shown && !dirty);

  return (
    <div className="tc-page">
      <p className="tc-crumb">
        <a href="/test-cases" onClick={(e) => { e.preventDefault(); navigate('/test-cases'); }}>Test cases</a> ›
      </p>
      <h1>
        {view ? shown!.flow.name : 'New test case'}
        {view && <span className="tag">version {shown!.version}{builtin ? ' · built-in' : ''}</span>}
      </h1>

      {builtin && (
        <p className="banner">
          Built-in test cases ship with ReleaseLens and cannot be changed.{' '}
          <button type="button" className="secondary" onClick={() => navigate(`/test-cases/new?from=${encodeURIComponent(view!.id)}`)}>Copy to edit</button>
        </p>
      )}
      {oldVersion && (
        <p className="banner">
          You are looking at version {shown!.version}. Versions never change; the latest is version {latest!.version}.{' '}
          <a href={`/test-cases/${view!.id}`} onClick={(e) => { e.preventDefault(); navigate(`/test-cases/${view!.id}`); }}>Edit the latest version</a>
        </p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {savedNote && <p className="saved" role="status">{savedNote}</p>}

      <div className="tc-layout">
        <form className="tc-form" onSubmit={save} noValidate>
          <fieldset disabled={readOnly} className="tc-plain">
            <label className="tc-field">
              Name
              <input value={draft.name} onChange={(e) => update({ ...draft, name: e.target.value })} placeholder="Request a refund" />
            </label>
            <Problem problems={problems} field="name" />
            <label className="tc-field">
              What the user is trying to do
              <textarea rows={2} value={draft.task} onChange={(e) => update({ ...draft, task: e.target.value })} placeholder="Ask for a refund on an order that arrived damaged" />
            </label>
            <Problem problems={problems} field="task" />
            <label className="tc-field">
              Test data file
              <input value={draft.fixtureRef} onChange={(e) => update({ ...draft, fixtureRef: e.target.value })} placeholder="my-app" />
            </label>
            <p className="tc-hint">
              Typed test values (emails, passwords) are read on the API machine from fixtures/data/{draft.fixtureRef || '…'}.local.json, never
              from this page.
            </p>
            <Problem problems={problems} field="fixtureRef" />

            <h2>Steps</h2>
            <p className="tc-hint">ReleaseLens does these steps, in order, on both the old and the new version, the way a person would.</p>
            <ol className="tc-steps">
              {draft.steps.map((s, i) => (
                <StepEditor
                  key={s.id}
                  step={s}
                  index={i}
                  count={draft.steps.length}
                  problems={problems}
                  onChange={(next) => setStep(i, next)}
                  onMove={(d) => moveStep(i, d)}
                  onDelete={() => deleteStep(i)}
                />
              ))}
            </ol>
            <Problem problems={problems} field="steps" />
            {!readOnly && (
              <div className="tc-add" role="group" aria-label="Add a step">
                <span>Add a step:</span>
                {KINDS.map((k) => <button key={k} type="button" className="secondary" onClick={() => addStep(k)}>+ {STEP_KIND_LABEL[k]}</button>)}
              </div>
            )}
          </fieldset>

          {problems.length > 0 && (
            <div className="tc-summary" role="alert">
              <p><strong>Fix {problems.length === 1 ? 'this' : `these ${problems.length} things`} before saving:</strong></p>
              <ul aria-label="Test case problems">{problems.map((p) => <li key={p.field + p.message}>{p.message}</li>)}</ul>
            </div>
          )}

          <div className="tc-actions">
            {!readOnly && (
              <button type="submit" disabled={saving}>
                {saving ? 'Saving…' : view ? `Save as version ${latest!.version + 1}` : 'Save test case'}
              </button>
            )}
            <button type="button" className="secondary" disabled={!canRun} onClick={() => navigate(runLink(view!.id, shown!.version))}>
              Run against old vs new
            </button>
            {view && dirty && <span className="tc-hint">Save first, so the run points at a saved version.</span>}
          </div>

          <details className="tc-json">
            <summary>Engineer view (JSON, read-only)</summary>
            <pre aria-label="Flow JSON">{JSON.stringify(previewFlow, null, 2)}</pre>
          </details>
        </form>

        {view && (
          <aside className="tc-history" aria-label="Version history">
            <h2>Versions</h2>
            <ol reversed>
              {[...view.versions].reverse().map((v) => (
                <li key={v.version} className={v.version === shown!.version ? 'tc-current' : undefined}>
                  <a
                    href={`/test-cases/${view.id}?version=${v.version}`}
                    onClick={(e) => { e.preventDefault(); navigate(v.version === latest!.version ? `/test-cases/${view.id}` : `/test-cases/${view.id}?version=${v.version}`); }}
                  >
                    Version {v.version}
                  </a>
                  {' · '}{v.flow.steps.length} steps · {v.createdAt ? formatTime(v.createdAt) : 'ships with ReleaseLens'}
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </div>
  );
}
