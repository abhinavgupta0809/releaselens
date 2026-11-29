import { countChecks } from '@releaselens/analysis/plain-english';
import type { Run } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { Icon, type IconName } from '../components/Icon';
import { CheckTag } from '../components/CheckTag';
import { candidateLabel, formatTime, isActive, RUN_STATUS_LABEL, runSubject, testCaseName } from '../labels';

function Count({ tone, icon, label, n }: { tone: string; icon: IconName; label: string; n: number }) {
  return (
    <>
      <span className={`check-tag check-${tone}`}><span className="check-icon"><Icon name={icon} size={14} /></span>{label}</span> {n}
    </>
  );
}

/** Pass / fail / inconclusive counts for one run, as text plus icon. */
function RunCounts({ run }: { run: Run }) {
  const c = countChecks(run.pairs, isActive(run));
  const inconclusive = c.needs_look + c.couldnt_run;
  return (
    <ul className="run-counts" aria-label={`${c.passed} passed, ${c.failedOnNew} failed, ${inconclusive} inconclusive, ${c.not_supported} not supported`}>
      <li><Count tone="passed" icon="check" label="Passed" n={c.passed} /></li>
      <li><Count tone="new_problem" icon="cross" label="Failed" n={c.failedOnNew} /></li>
      {inconclusive > 0 && <li><Count tone="needs_look" icon="question" label="Inconclusive" n={inconclusive} /></li>}
      {c.not_supported > 0 && <li><CheckTag state="not_supported" /> {c.not_supported}</li>}
      {c.running > 0 && <li><CheckTag state="running" /> {c.running}</li>}
    </ul>
  );
}

export function Runs({ navigate }: { navigate: (path: string) => void }) {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listAllRuns().then((r) => setRuns(r.runs)).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className="runs-page">
      <header className="report-head">
        <h1>Past results</h1>
        <p className="section-lede">Every comparison, newest first. “Failed” counts checks that failed on the new version, new or already broken.</p>
      </header>
      {error && <p className="error" role="alert">Could not load runs: {error}</p>}
      {!runs && !error && <p role="status">Loading runs…</p>}
      {runs?.length === 0 && (
        <p>
          No runs yet. <a href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>Start a comparison</a>.
        </p>
      )}
      {runs && runs.length > 0 && (
        <div className="matrix-scroll" role="region" aria-label="Runs table, scrolls sideways" tabIndex={0}>
          <table className="runs-table">
            <caption className="visually-hidden">Past runs with their results</caption>
            <thead>
              <tr>
                <th scope="col">Test case</th>
                <th scope="col">New version</th>
                <th scope="col">Date</th>
                <th scope="col">Checks</th>
                <th scope="col">Run status</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <a href={`/runs/${r.id}`} onClick={(e) => { e.preventDefault(); navigate(`/runs/${r.id}`); }}>{testCaseName(r)}</a>
                    {r.source === 'recorded' && <span className="tag">recorded</span>}
                  </th>
                  <td>{r.request.target === 'custom' ? runSubject(r) : candidateLabel(r)}</td>
                  <td>{formatTime(r.createdAt)}</td>
                  <td><RunCounts run={r} /></td>
                  <td>{RUN_STATUS_LABEL[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
