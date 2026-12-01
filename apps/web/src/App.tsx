import { Fragment, useCallback, useEffect, useState } from 'react';
import { ResetDemo } from './components/ResetDemo';
import { Compare } from './pages/Compare';
import { Evals } from './pages/Evals';
import { EvalSet } from './pages/EvalSet';
import { Help } from './pages/Help';
import { Home } from './pages/Home';
import { NewComparison } from './pages/NewComparison';
import { RunReport } from './pages/RunReport';
import { Runs } from './pages/Runs';
import { TestCaseEditor } from './pages/TestCaseEditor';
import { TestCases } from './pages/TestCases';

export function App() {
  const [path, setPath] = useState(window.location.pathname + window.location.search);
  // A reset starts every page again, so no prototype keeps an old cart.
  const [reset, setReset] = useState<{ n: number; message: string | null }>({ n: 0, message: null });

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: string) => {
    window.history.pushState(null, '', next);
    setPath(next);
    setReset((r) => ({ ...r, message: null }));
    window.scrollTo(0, 0);
  }, []);

  const [pathname = '/', query = ''] = path.split('?');
  const search = query ? `?${query}` : '';
  const runId = pathname.match(/^\/runs\/([A-Za-z0-9_]+)$/)?.[1];
  const compareId = pathname.match(/^\/compare\/([a-z0-9-]+)$/)?.[1];
  const params = new URLSearchParams(query);
  const step = params.get('step');
  const testCaseId = pathname.match(/^\/test-cases\/([a-z0-9-]+)$/)?.[1];
  const go = (to: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(to); };
  const current = (match: boolean) => (match ? 'page' : undefined);

  const page = runId ? <RunReport runId={runId} navigate={navigate} />
    : compareId ? <Compare key={compareId} buildId={compareId} step={step === 'code' || step === 'test' || step === 'changes' ? step : 'look'} runId={/^run_[a-z0-9_]+$/.test(params.get('run') ?? '') ? params.get('run')! : null} navigate={navigate} />
    : pathname === '/help' ? <Help />
    : pathname === '/runs' ? <Runs navigate={navigate} />
      : pathname === '/evals' ? <Evals navigate={navigate} />
      : pathname === '/evals/set' ? <EvalSet navigate={navigate} />
      : pathname === '/test-cases' ? <TestCases navigate={navigate} />
        : pathname === '/test-cases/new' ? <TestCaseEditor key={path} navigate={navigate} search={search} />
          : testCaseId ? <TestCaseEditor key={testCaseId} navigate={navigate} id={testCaseId} search={search} />
            : pathname === '/advanced' || params.has('testCase') ? <NewComparison key={search} navigate={navigate} search={search} />
              : pathname === '/' ? <Home navigate={navigate} />
                : <><h1>That page doesn’t exist</h1><p><a href="/" onClick={go('/')}>Go to the start page</a></p></>;

  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <header className="app-header">
        <a href="/" className="brand" onClick={go('/')}>ReleaseLens</a>
        <nav className="app-nav" aria-label="Main">
          <a href="/" onClick={go('/')} aria-current={current(pathname === '/' || !!compareId)}>Start</a>
          <a href="/runs" onClick={go('/runs')} aria-current={current(pathname.startsWith('/runs'))}>Past results</a>
          <a href="/evals" onClick={go('/evals')} aria-current={current(pathname.startsWith('/evals'))}>How well it works</a>
          <a href="/advanced" onClick={go('/advanced')} aria-current={current(pathname === '/advanced')}>Your own app</a>
          <a href="/test-cases" onClick={go('/test-cases')} aria-current={current(pathname.startsWith('/test-cases'))}>Test cases</a>
          <a href="/help" onClick={go('/help')} aria-current={current(pathname === '/help')}>Help</a>
        </nav>
        <span className="scope">Local prototype, demo data only</span>
        <ResetDemo onReset={(message) => { navigate('/'); setReset((r) => ({ n: r.n + 1, message })); }} />
      </header>
      <main id="main" tabIndex={-1}>
        <div role="status">{reset.message && <p className="reset-done">{reset.message}</p>}</div>
        <Fragment key={reset.n}>{page}</Fragment>
      </main>
    </>
  );
}
