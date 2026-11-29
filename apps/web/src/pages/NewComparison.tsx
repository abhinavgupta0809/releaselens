import {
  type CandidateBuildId, type CreateRunInput, EARLIER_BUILDS, type Flow, flowIdOfBuild, FlowSchema, type OptionsView, type ProfileId, type Run, SCENARIOS,
  type TestCaseSummary, type TestCaseVersion,
} from '@releaselens/contracts';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { formatTime, PROFILE_PLAIN, RUN_STATUS_LABEL, runSubject } from '../labels';
import { testCaseApi } from '../test-cases/api';

type Target = 'demo' | 'earlier' | 'custom';

/** The four checks people recognise; the rest are under "More checks". */
const MAIN_PROFILES: ProfileId[] = ['standard', 'small_screen', 'keyboard', 'pointer_cancel'];

// A starting point for "Your app": the step types and target kinds the runner supports.
const EXAMPLE_FLOW = `{
  "schemaVersion": 1,
  "id": "login-v1",
  "name": "Sign in",
  "task": "Sign in with the prepared test account",
  "fixtureRef": "my-app",
  "steps": [
    { "id": "open", "type": "navigate", "path": "/login" },
    { "id": "email", "type": "enterText", "target": { "by": "label", "text": "Email", "exact": true }, "valueRef": "fixture.email" },
    { "id": "password", "type": "enterText", "target": { "by": "label", "text": "Password", "exact": true }, "valueRef": "fixture.password" },
    { "id": "submit", "type": "activate", "target": { "by": "role", "role": "button", "name": "Sign in", "exact": true } },
    { "id": "signed-in", "type": "assertVisible", "target": { "by": "role", "role": "heading", "name": "My account", "exact": true } }
  ]
}`;

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

function parseFlow(text: string): { flow: Flow | null; problems: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return { flow: null, problems: [`Not valid JSON: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const parsed = FlowSchema.safeParse(json);
  if (parsed.success) return { flow: parsed.data, problems: [] };
  return { flow: null, problems: parsed.error.issues.map((i) => `${i.path.join('.') || 'flow'}: ${i.message}`) };
}

export function NewComparison({ navigate, search = '' }: { navigate: (path: string) => void; search?: string }) {
  // ?testCase=<id>&version=<n> arrives from a test case's "Run against old vs new".
  const linked = useMemo(() => {
    const params = new URLSearchParams(search);
    const id = params.get('testCase');
    const version = Number(params.get('version'));
    return id ? { id, version: Number.isInteger(version) && version >= 1 ? version : null } : null;
  }, [search]);
  const [options, setOptions] = useState<OptionsView | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [target, setTarget] = useState<Target>(linked ? 'custom' : 'demo');
  const [testCases, setTestCases] = useState<TestCaseSummary[]>([]);
  // '' means the engineer pastes flow JSON; otherwise a saved or built-in test case id.
  const [testCaseId, setTestCaseId] = useState(linked?.id ?? '');
  const [testCaseVersion, setTestCaseVersion] = useState<TestCaseVersion | null>(null);
  const [testCaseError, setTestCaseError] = useState<string | null>(null);
  const [build, setBuild] = useState<CandidateBuildId>('cand-02');
  const [release, setRelease] = useState<CandidateBuildId>('cand-08');
  const [baselineUrl, setBaselineUrl] = useState('');
  const [candidateUrl, setCandidateUrl] = useState('');
  const [baselineAlsoAllow, setBaselineAlsoAllow] = useState('');
  const [candidateAlsoAllow, setCandidateAlsoAllow] = useState('');
  const [flowText, setFlowText] = useState(EXAMPLE_FLOW);
  const [profiles, setProfiles] = useState<ProfileId[]>(linked ? ['standard'] : MAIN_PROFILES);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.getOptions().then(setOptions).catch((e: Error) => setError(`Cannot reach the API: ${e.message}`));
    api.listRuns().then((r) => setRuns(r.runs)).catch(() => undefined);
    testCaseApi.list().then(setTestCases).catch(() => undefined);
  }, []);

  // Load the exact version to run: the linked one, or the latest when chosen from the list.
  useEffect(() => {
    setTestCaseVersion(null);
    setTestCaseError(null);
    if (!testCaseId) return;
    let cancelled = false;
    const pinned = linked?.id === testCaseId ? linked.version : null;
    (pinned ? Promise.resolve(pinned) : testCaseApi.get(testCaseId).then((v) => v.versions[v.versions.length - 1]!.version))
      .then((version) => testCaseApi.getVersion(testCaseId, version))
      .then((v) => !cancelled && setTestCaseVersion(v))
      .catch((e: Error) => !cancelled && setTestCaseError(`Cannot load that test case: ${e.message}`));
    return () => { cancelled = true; };
  }, [testCaseId, linked]);

  const pasted = useMemo(() => parseFlow(flowText), [flowText]);
  const flow = testCaseId ? testCaseVersion?.flow ?? null : pasted.flow;
  const problems = testCaseId ? [] : pasted.problems;

  // Only the demo apps start with every check ticked: a run on your own app really submits its forms, once per check.
  const chooseTarget = (next: Target) => {
    setTarget(next);
    setProfiles(next === 'demo' ? MAIN_PROFILES : ['standard']);
  };

  const toggle = (id: ProfileId) =>
    setProfiles((current) => (current.includes(id) ? current.filter((p) => p !== id) : [...current, id]));

  const ready = profiles.length > 0 && (target !== 'custom' || (flow !== null && baselineUrl.trim() !== '' && candidateUrl.trim() !== ''));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const chosen = target === 'demo' ? release : build;
    const input: CreateRunInput = target !== 'custom'
      ? { candidateBuild: chosen, flowId: flowIdOfBuild(chosen), profiles }
      : {
        target: 'custom',
        baselineUrl: baselineUrl.trim(),
        candidateUrl: candidateUrl.trim(),
        baselineAlsoAllow: lines(baselineAlsoAllow),
        candidateAlsoAllow: lines(candidateAlsoAllow),
        flow: flow!,
        profiles,
      };
    try {
      const { runId } = await api.createRun(input);
      navigate(`/runs/${runId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the run.');
      setSubmitting(false);
    }
  };

  const allowedHosts = options?.customTargets.allowedHosts ?? [];

  return (
    <>
      <h1>Can everyone still do it on the next release?</h1>
      <p className="lede">
        Pick an app and its next release. ReleaseLens does the same task on both versions in a real browser, the way different people would,
        and shows you where they part ways.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {options && (
        <form className="new-run" onSubmit={submit}>
          <fieldset className="target-choice">
            <legend>What to test</legend>
            <label className="profile-option">
              <input type="radio" name="target" checked={target === 'demo'} onChange={() => chooseTarget('demo')} />
              Demo apps
            </label>
            <label className="profile-option">
              <input type="radio" name="target" checked={target === 'earlier'} onChange={() => chooseTarget('earlier')} />
              Earlier test builds
            </label>
            <label className="profile-option">
              <input type="radio" name="target" checked={target === 'custom'} onChange={() => chooseTarget('custom')} />
              Your app (two URLs and a flow)
            </label>
          </fieldset>

          {target === 'demo' ? (
            <div className="scenarios">
              {SCENARIOS.map((s) => {
                const picked = s.builds.find((b) => b.id === release);
                const shown = picked ?? s.builds[0]!;
                return (
                  <fieldset key={s.id} className={`scenario${picked ? ' scenario-picked' : ''}`}>
                    <legend>{s.name}: {s.task}</legend>
                    <div className="thumbs">
                      <figure><img src={`/thumbs/${s.id}-today.png`} alt={`${s.name}, live today: first page`} width={320} height={240} /><figcaption>Live today</figcaption></figure>
                      <span className="thumb-arrow" aria-hidden="true">→</span>
                      <figure><img src={`/thumbs/${shown.id}.png`} alt={`${s.name}, ${shown.label.toLowerCase()}: first page`} width={320} height={240} /><figcaption>{shown.label}</figcaption></figure>
                    </div>
                    <div className="releases">
                      {s.builds.map((b) => (
                        <label key={b.id} className="release-option">
                          <input type="radio" name="release" checked={release === b.id} onChange={() => setRelease(b.id)} aria-label={`${s.name}: ${b.label}`} />
                          {b.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          ) : target === 'earlier' ? (
            <>
              <label>
                Candidate build
                <select value={build} onChange={(e) => setBuild(e.target.value as CandidateBuildId)}>
                  {options.builds.filter((b) => EARLIER_BUILDS.includes(b.id)).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
                </select>
              </label>
              <p className="note">Baseline: the baseline build of the demo store. Flow: checkout-v1.</p>
            </>
          ) : (
            <>
              <label>
                Baseline URL (the version that works)
                <input type="url" value={baselineUrl} onChange={(e) => setBaselineUrl(e.target.value)} placeholder="http://localhost:5000" required />
              </label>
              <label>
                Candidate URL (the version to check)
                <input type="url" value={candidateUrl} onChange={(e) => setCandidateUrl(e.target.value)} placeholder="http://localhost:5001" required />
              </label>
              <p className="note">
                Origin only, no path. Allowed: localhost{allowedHosts.length > 0 ? `, ${allowedHosts.join(', ')}` : ''}.
                {allowedHosts.length === 0 && ' Public hosts need RL_ALLOWED_TARGET_HOSTS in the API’s environment.'} Only test apps you own
                or are permitted to automate; the runner really submits forms.
              </p>
              <details>
                <summary>Other origins the pages may load from (for example an API host)</summary>
                <label className="note-field">
                  Baseline also allows (one origin per line)
                  <textarea rows={2} value={baselineAlsoAllow} onChange={(e) => setBaselineAlsoAllow(e.target.value)} placeholder="https://api.example.com" />
                </label>
                <label className="note-field">
                  Candidate also allows (one origin per line)
                  <textarea rows={2} value={candidateAlsoAllow} onChange={(e) => setCandidateAlsoAllow(e.target.value)} placeholder="https://api-staging.example.com" />
                </label>
              </details>
              <label>
                Test case
                <select value={testCaseId} onChange={(e) => setTestCaseId(e.target.value)}>
                  <option value="">Paste flow JSON (engineers)</option>
                  {testCases.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}{t.source === 'builtin' ? ' (built-in)' : ''}</option>
                  ))}
                </select>
              </label>
              {testCaseId ? (
                testCaseError ? <p className="error" role="alert">{testCaseError}</p>
                  : !testCaseVersion ? <p className="note">Loading test case…</p>
                    : (
                      <p className="note">
                        Test case “{testCaseVersion.flow.name}”, version {testCaseVersion.version}: {testCaseVersion.flow.steps.length} steps.
                        The run keeps this exact version even if the test case is edited later.{' '}
                        <a href={`/test-cases/${testCaseVersion.testCaseId}`} onClick={(e) => { e.preventDefault(); navigate(`/test-cases/${testCaseVersion.testCaseId}`); }}>
                          View or edit the test case
                        </a>
                        . Typed values are read on the API machine from fixtures/data/{testCaseVersion.flow.fixtureRef}.local.json.
                      </p>
                    )
              ) : (
              <>
              <label className="note-field">
                Flow (JSON)
                <textarea className="code" rows={14} spellCheck={false} value={flowText} onChange={(e) => setFlowText(e.target.value)} />
              </label>
              {problems.length > 0 ? (
                <ul className="error" aria-label="Flow problems">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
              ) : (
                <p className="note">
                  Flow “{flow!.name}”: {flow!.steps.length} steps. Typed values are read on the API machine from
                  fixtures/data/{flow!.fixtureRef}.local.json; they are never stored with the run or sent to the model.
                </p>
              )}
              </>
              )}
            </>
          )}

          <fieldset>
            <legend>Check it the way these people would (up to 4)</legend>
            {[...MAIN_PROFILES.flatMap((id) => options.profiles.filter((p) => p.id === id)), ...options.profiles.filter((p) => !MAIN_PROFILES.includes(p.id))].map((p) => (
              <label key={p.id} className="profile-option">
                <input type="checkbox" checked={profiles.includes(p.id)} onChange={() => toggle(p.id)} disabled={!profiles.includes(p.id) && profiles.length >= 4} />
                {PROFILE_PLAIN[p.id] && <><strong>{PROFILE_PLAIN[p.id]!.name}</strong> <span className="profile-hint">{PROFILE_PLAIN[p.id]!.hint}</span></>}
                <span className="profile-technical">{p.label}</span>
                {p.verification === 'unsupported' && <span className="tag">will be recorded as unsupported</span>}
              </label>
            ))}
          </fieldset>
          <button type="submit" disabled={!ready || submitting}>{submitting ? 'Starting…' : 'Run comparison'}</button>
        </form>
      )}

      <h2>Recent runs</h2>
      {runs.length === 0 ? (
        <p className="note">No runs yet.</p>
      ) : (
        <ul className="run-list">
          {runs.map((r) => (
            <li key={r.id}>
              <a href={`/runs/${r.id}`} onClick={(e) => { e.preventDefault(); navigate(`/runs/${r.id}`); }}>
                {runSubject(r)} · {r.request.profiles.join(', ')}
              </a>{' '}
              · {RUN_STATUS_LABEL[r.status]} · {r.findings.length} finding{r.findings.length === 1 ? '' : 's'} · {formatTime(r.createdAt)}
              {r.source === 'recorded' && <span className="tag">recorded</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
