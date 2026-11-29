import { checkState } from '@releaselens/analysis/plain-english';
import type { Run, RunView } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { AccessibilityTreeChanges } from '../components/AccessibilityTreeChanges';
import { CheckSummaryCard, FailureCard } from '../components/CheckCard';
import { CheckTag } from '../components/CheckTag';
import { ResultsMatrix } from '../components/ResultsMatrix';
import { ReviewPanel } from '../components/ReviewPanel';
import { VerdictHeader } from '../components/VerdictHeader';
import { buildLabel, candidateLabel, formatTime, isActive, plainHeadline, PROFILE_PLAIN, profileName, profileShort, testCaseName } from '../labels';

const POLL_MS = 1_000;

const alsoAllowed = (origins: string[]) => (origins.length ? ` (also allowed: ${origins.join(', ')})` : '');

function RunDetails({ run }: { run: Run }) {
  return (
    <section className="run-details" aria-labelledby="run-details-title">
      <h2 id="run-details-title">Run details</h2>
      <dl className="identity">
        {run.request.target === 'custom' ? (
          <>
            <dt>Old (baseline)</dt><dd>{run.request.baseline.origin}{alsoAllowed(run.request.baseline.alsoAllow)}</dd>
            <dt>New (candidate)</dt><dd>{run.request.candidate.origin}{alsoAllowed(run.request.candidate.alsoAllow)}</dd>
            <dt>Test case</dt><dd>{run.request.flow.id} · {run.request.flow.task} · version {run.request.flowHash.slice(0, 12)}</dd>
          </>
        ) : (
          <>
            <dt>Old (baseline)</dt><dd>{buildLabel('baseline')} (local demo store)</dd>
            <dt>New (candidate)</dt><dd>{buildLabel(run.request.candidateBuild)} (local demo store)</dd>
            <dt>Test case</dt><dd>{run.request.flowId} · version {run.request.flowHash.slice(0, 12)}</dd>
          </>
        )}
        <dt>Run</dt><dd>{run.id} · started {formatTime(run.createdAt)}</dd>
      </dl>
      {run.request.target === 'custom' && (
        <p className="note">
          Your app: each side starts from a fresh browser with no cookies, but the app’s own data is not reset between runs.
        </p>
      )}
    </section>
  );
}

export function RunReport({ runId, navigate }: { runId: string; navigate: (path: string) => void }) {
  const [view, setView] = useState<RunView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const next = await api.getRun(runId);
        if (stopped) return;
        setView(next);
        setError(null);
        if (isActive(next.run)) timer = setTimeout(load, POLL_MS);
      } catch (e) {
        if (stopped) return;
        setError(e instanceof Error ? e.message : 'Could not load the run.');
        timer = setTimeout(load, POLL_MS * 3);
      }
    };
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [runId]);

  // Evidence links can point into a closed "For engineers" fold; open it so the jump lands on something visible.
  useEffect(() => {
    const reveal = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      const fold = target?.closest('details');
      if (fold && !fold.open) {
        fold.open = true;
        target!.scrollIntoView();
      }
    };
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);

  if (!view) return <p role="status">{error ?? 'Loading run…'}</p>;
  const { run } = view;
  const active = isActive(run);
  const needsAttention = run.pairs.filter((p) => !['passed', 'not_supported', 'running'].includes(checkState(p, active)));
  const others = run.pairs.filter((p) => !needsAttention.includes(p));
  const link = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };

  return (
    <div className="report">
      <nav className="crumbs" aria-label="Breadcrumb">
        <a href="/runs" onClick={link('/runs')}>All runs</a>
        <span aria-hidden="true"> / </span>
        <a href="/" onClick={link('/')}>New comparison</a>
      </nav>
      <header className="report-head">
        <p className="eyebrow">Comparison report</p>
        <h1>{testCaseName(run)}</h1>
        <p className="report-subject">
          Old: <strong>{buildLabel('baseline')}</strong> <span aria-hidden="true">→</span> New: <strong>{candidateLabel(run)}</strong>
          {' · '}{run.pairs.map((p) => profileName(p)).join(', ')} · started {formatTime(run.createdAt)}
        </p>
      </header>
      {error && <p className="error" role="alert">Connection problem: {error}. Retrying.</p>}

      {plainHeadline(run) && <p className="plain-headline">{plainHeadline(run)}</p>}
      <ul className="who" aria-label="Who is affected">
        {run.pairs.map((p) => (
          <li key={p.profileId} className={`who-tile who-${checkState(p, active)}`}>
            <span className="who-name">{profileName(p)}</span>
            {PROFILE_PLAIN[p.profileId] && <span className="who-hint">{PROFILE_PLAIN[p.profileId]!.hint}</span>}
            <CheckTag state={checkState(p, active)} />
          </li>
        ))}
      </ul>

      <VerdictHeader run={run} />
      {active && run.status !== 'cancelling' && (
        <button type="button" className="secondary" onClick={() => api.cancelRun(run.id).catch((e: Error) => setError(e.message))}>
          Cancel run
        </button>
      )}

      {needsAttention.length > 0 && (
        <section className="report-section" aria-labelledby="failures-title">
          <h2 id="failures-title">What went wrong</h2>
          <p className="section-lede">Each card says what the test saw in plain words. Raw errors are kept, unchanged, under “For engineers”.</p>
          {needsAttention.map((pair) => <FailureCard key={pair.profileId} run={run} pair={pair} />)}
        </section>
      )}

      {run.findings.length > 0 && (
        <section className="report-section decision" aria-labelledby="decision-title">
          <h2 id="decision-title">Your release decision</h2>
          {run.findings.map((finding) => {
            const pair = run.pairs.find((p) => p.profileId === finding.profileId);
            const review = view.reviews.find((r) => r.findingId === finding.id) ?? null;
            return (
              <ReviewPanel
                key={`${finding.id}-${review?.revision ?? 0}`}
                finding={finding}
                review={review}
                title={pair ? `For “${profileName(pair)}”${profileName(pair) === profileShort(pair.label) ? '' : ` (${profileShort(pair.label)})`}` : undefined}
              />
            );
          })}
        </section>
      )}

      {others.length > 0 && (
        <section className="report-section" aria-labelledby="others-title">
          <h2 id="others-title">{needsAttention.length > 0 ? 'Other checks' : 'Checks'}</h2>
          {others.map((pair) => <CheckSummaryCard key={pair.profileId} run={run} pair={pair} open={needsAttention.length === 0 && pair === others[0]} />)}
        </section>
      )}

      <AccessibilityTreeChanges run={run} />
      <ResultsMatrix run={run} />
      <RunDetails run={run} />
    </div>
  );
}
