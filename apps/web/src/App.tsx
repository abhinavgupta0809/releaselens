import { useCallback, useEffect, useState } from 'react';
import { Evals } from './pages/Evals';
import { NewComparison } from './pages/NewComparison';
import { RunReport } from './pages/RunReport';
import { Runs } from './pages/Runs';
import { TestCaseEditor } from './pages/TestCaseEditor';
import { TestCases } from './pages/TestCases';

export function App() {
  const [path, setPath] = useState(window.location.pathname + window.location.search);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: string) => {
    window.history.pushState(null, '', next);
    setPath(next);
    window.scrollTo(0, 0);
  }, []);

  const [pathname = '/', query = ''] = path.split('?');
  const search = query ? `?${query}` : '';
  const runId = pathname.match(/^\/runs\/([A-Za-z0-9_]+)$/)?.[1];
  const testCaseId = pathname.match(/^\/test-cases\/([a-z0-9-]+)$/)?.[1];
  const go = (to: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(to); };
  const current = (match: boolean) => (match ? 'page' : undefined);

  const page = runId ? <RunReport runId={runId} navigate={navigate} />
    : pathname === '/runs' ? <Runs navigate={navigate} />
      : pathname === '/evals' ? <Evals />
      : pathname === '/test-cases' ? <TestCases navigate={navigate} />
        : pathname === '/test-cases/new' ? <TestCaseEditor key={path} navigate={navigate} search={search} />
          : testCaseId ? <TestCaseEditor key={testCaseId} navigate={navigate} id={testCaseId} search={search} />
            : <NewComparison key={search} navigate={navigate} search={search} />;

  return (
    <>
      <header className="app-header">
        <a href="/" className="brand" onClick={go('/')}>ReleaseLens</a>
        <nav className="app-nav" aria-label="Main">
          <a href="/" onClick={go('/')} aria-current={current(pathname === '/')}>New comparison</a>
          <a href="/test-cases" onClick={go('/test-cases')} aria-current={current(pathname.startsWith('/test-cases'))}>Test cases</a>
          <a href="/runs" onClick={go('/runs')} aria-current={current(pathname.startsWith('/runs'))}>Runs</a>
          <a href="/evals" onClick={go('/evals')} aria-current={current(pathname === '/evals')}>Evals</a>
        </nav>
        <span className="scope">Local prototype · single user · demo fixtures only</span>
      </header>
      <main>{page}</main>
    </>
  );
}
