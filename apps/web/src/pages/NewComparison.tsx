import type { CandidateBuildId, OptionsView, ProfileId, Run } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { buildLabel, formatTime, RUN_STATUS_LABEL } from '../labels';

export function NewComparison({ navigate }: { navigate: (path: string) => void }) {
  const [options, setOptions] = useState<OptionsView | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [build, setBuild] = useState<CandidateBuildId>('cand-02');
  const [profiles, setProfiles] = useState<ProfileId[]>(['standard']);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.getOptions().then(setOptions).catch((e: Error) => setError(`Cannot reach the API: ${e.message}`));
    api.listRuns().then((r) => setRuns(r.runs)).catch(() => undefined);
  }, []);

  const toggle = (id: ProfileId) =>
    setProfiles((current) => (current.includes(id) ? current.filter((p) => p !== id) : [...current, id]));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const { runId } = await api.createRun({ candidateBuild: build, flowId: 'checkout-v1', profiles });
      navigate(`/runs/${runId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the run.');
      setSubmitting(false);
    }
  };

  return (
    <>
      <h1>New comparison</h1>
      <p className="lede">
        Runs the prepared checkout task (“Buy one item using the prepared test account”) in real Chromium against the baseline and a
        candidate build of the local demo store, then compares what happened.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {options && (
        <form className="new-run" onSubmit={submit}>
          <label>
            Candidate build
            <select value={build} onChange={(e) => setBuild(e.target.value as CandidateBuildId)}>
              {options.builds.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
          </label>
          <p className="note">Baseline: the baseline build of the demo store. Flow: checkout-v1.</p>
          <fieldset>
            <legend>Profiles to execute</legend>
            {options.profiles.map((p) => (
              <label key={p.id} className="profile-option">
                <input type="checkbox" checked={profiles.includes(p.id)} onChange={() => toggle(p.id)} />
                {p.label}
                {p.verification === 'unsupported' && <span className="tag">will be recorded as unsupported</span>}
              </label>
            ))}
          </fieldset>
          <button type="submit" disabled={profiles.length === 0 || submitting}>{submitting ? 'Starting…' : 'Run comparison'}</button>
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
                {buildLabel(r.request.candidateBuild)} · {r.request.profiles.join(', ')}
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
