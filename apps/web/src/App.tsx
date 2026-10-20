import { useCallback, useEffect, useState } from 'react';
import { NewComparison } from './pages/NewComparison';
import { RunReport } from './pages/RunReport';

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

  const runId = path.match(/^\/runs\/([A-Za-z0-9_]+)$/)?.[1];
  return (
    <>
      <header className="app-header">
        <a href="/" className="brand" onClick={(e) => { e.preventDefault(); navigate('/'); }}>ReleaseLens</a>
        <span className="scope">Local prototype · single user · demo fixtures only</span>
      </header>
      <main>{runId ? <RunReport runId={runId} navigate={navigate} /> : <NewComparison navigate={navigate} />}</main>
    </>
  );
}
