import { useCallback, useEffect, useState } from 'react';
import { NewComparison } from './pages/NewComparison';
import { RunReport } from './pages/RunReport';
import { Runs } from './pages/Runs';

export function App() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: string) => {
    window.history.pushState(null, '', next);
    setPath(next);
    window.scrollTo(0, 0);
  }, []);

  const go = (to: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(to); };
  const runId = path.match(/^\/runs\/([A-Za-z0-9_]+)$/)?.[1];
  const page = runId ? <RunReport runId={runId} navigate={navigate} />
    : path === '/runs' ? <Runs navigate={navigate} />
    : <NewComparison navigate={navigate} />;
  return (
    <>
      <header className="app-header">
        <a href="/" className="brand" onClick={go('/')}>ReleaseLens</a>
        <nav className="app-nav" aria-label="Main">
          <a href="/" onClick={go('/')} aria-current={path === '/' ? 'page' : undefined}>New comparison</a>
          <a href="/runs" onClick={go('/runs')} aria-current={path.startsWith('/runs') ? 'page' : undefined}>Runs</a>
        </nav>
        <span className="scope">Local prototype · single user · demo fixtures only</span>
      </header>
      <main>{page}</main>
    </>
  );
}
