import type { TestCaseSummary } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { formatTime } from '../labels';
import { runLink, testCaseApi } from '../test-cases/api';
import '../test-cases.css';

export function TestCases({ navigate }: { navigate: (path: string) => void }) {
  const [testCases, setTestCases] = useState<TestCaseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    testCaseApi.list().then(setTestCases).catch((e: Error) => setError(`Cannot load test cases: ${e.message}`));
  }, []);

  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };

  return (
    <div className="tc-page">
      <h1>Test cases</h1>
      <p className="lede">
        A test case is one task a user does, written as steps. Run it against the old and new version of your app to see what changed.
        Saving an edit makes a new version; earlier versions and the runs that used them stay as they were.
      </p>
      <p><button type="button" onClick={() => navigate('/test-cases/new')}>New test case</button></p>
      {error && <p className="error" role="alert">{error}</p>}
      {testCases && (
        <table className="tc-table">
          <thead>
            <tr><th scope="col">Name</th><th scope="col">What the user is trying to do</th><th scope="col">Steps</th><th scope="col">Version</th><th scope="col"><span className="tc-sr">Actions</span></th></tr>
          </thead>
          <tbody>
            {testCases.map((t) => (
              <tr key={t.id}>
                <td>
                  <a href={`/test-cases/${t.id}`} onClick={go(`/test-cases/${t.id}`)}>{t.name}</a>
                  {t.source === 'builtin' && <span className="tag">built-in</span>}
                </td>
                <td>{t.task}</td>
                <td>{t.stepCount}</td>
                <td>v{t.latestVersion}{t.updatedAt && <span className="tc-hint"> · {formatTime(t.updatedAt)}</span>}</td>
                <td><a href={runLink(t.id, t.latestVersion)} onClick={go(runLink(t.id, t.latestVersion))}>Run against old vs new</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
