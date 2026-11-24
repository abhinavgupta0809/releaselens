import { useCallback, useEffect, useState } from 'react';
import { NewComparison } from './pages/NewComparison';
import { RunReport } from './pages/RunReport';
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
  const link = (to: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(to); };
  return (
    <>
      <header className="app-header">
        <a href="/" className="brand" onClick={(e) => { e.preventDefault(); navigate('/'); }}>ReleaseLens</a>
        <nav className="app-nav" aria-label="Main">
          <a href="/" onClick={link('/')}>New comparison</a>
          <a href="/test-cases" onClick={link('/test-cases')}>Test cases</a>
        </nav>
        <span className="scope">Local prototype · single user · demo fixtures only</span>
      </header>
      <main>
        {runId ? <RunReport runId={runId} navigate={navigate} />
          : pathname === '/test-cases' ? <TestCases navigate={navigate} />
            : pathname === '/test-cases/new' ? <TestCaseEditor key={path} navigate={navigate} search={search} />
              : testCaseId ? <TestCaseEditor key={testCaseId} navigate={navigate} id={testCaseId} search={search} />
                : <NewComparison key={search} navigate={navigate} search={search} />}
      </main>
    </>
  );
}
