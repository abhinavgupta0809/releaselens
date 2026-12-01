import { checkState, translatePair } from '@releaselens/analysis/plain-english';
import type { Review, Run, RunView } from '@releaselens/contracts';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { AccessibilityTreeChanges } from '../components/AccessibilityTreeChanges';
import { CheckSummaryCard, FailureCard } from '../components/CheckCard';
import { CodeVersusPeople } from '../components/CodeVersusPeople';
import { RunProgress } from '../components/RunProgress';
import { Stepper } from '../components/Stepper';
import { VersionLabel } from '../components/VersionLabel';
import { ResultsMatrix } from '../components/ResultsMatrix';
import { Icon } from '../components/Icon';
import { ProblemCard } from '../components/ProblemCard';
import { ResultSummary } from '../components/ResultSummary';
import { TrustStrip } from '../components/TrustStrip';
import { VerdictHeader } from '../components/VerdictHeader';
import { buildLabel, candidateLabel, flowStepsById, formatTime, isActive, PROFILE_PLAIN, profileName, runFlow, testCaseName } from '../labels';
import { NOT_TESTED, problemsOf } from '../problems';

import { findRelease } from '../prototypes';

const POLL_MS = 1_000;
/** While real frames are arriving, so the test can be watched. */
const LIVE_POLL_MS = 300;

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
        if (isActive(next.run)) timer = setTimeout(load, next.run.live ? LIVE_POLL_MS : POLL_MS);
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
      let opened = false;
      for (let fold = target?.closest('details'); fold; fold = fold.parentElement?.closest('details')) {
        if (!fold.open) opened = fold.open = true;
      }
      if (opened) target!.scrollIntoView();
    };
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, []);

  if (!view) return <p role="status">{error ?? 'Loading run…'}</p>;
  const { run } = view;
  const release = run.request.target === 'custom' ? null : findRelease(run.request.candidateBuild);
  const active = isActive(run);
  const needsAttention = run.pairs.filter((p) => !['passed', 'not_supported', 'running'].includes(checkState(p, active)));
  const others = run.pairs.filter((p) => !needsAttention.includes(p));
  const link = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };

  const problems = problemsOf(run);
  const unclear = run.pairs.filter((p) => ['needs_look', 'couldnt_run', 'not_supported'].includes(checkState(p, active)));
  const notTried = (['standard', 'small_screen', 'zoom300', 'zoom400', 'keyboard', 'double_press', 'pointer_cancel'] as const).filter((id) => !run.pairs.some((p) => p.profileId === id)).map((id) => PROFILE_PLAIN[id]!.name);
  const saved = (done: Review[]) => setView((v) => v && { ...v, reviews: [...v.reviews.filter((r) => !done.some((d) => d.findingId === r.findingId)), ...done] });

  return (
    <div className="report">
      <nav className="crumbs" aria-label="Breadcrumb">
        <a href="/runs" onClick={link('/runs')}>All runs</a>
        <span aria-hidden="true"> / </span>
        <a href="/" onClick={link('/')}>Start</a>
      </nav>
      <header className="report-head">
        <p className="report-task">{release ? `${release.scenario.name}: ${release.scenario.task.charAt(0).toLowerCase()}${release.scenario.task.slice(1)}` : testCaseName(run)}</p>
        <p className="report-subject">
          <VersionLabel side="old" /> <span>compared with</span> <VersionLabel side="new" name={release?.build.label ?? candidateLabel(run)} />
          <span>started {formatTime(run.createdAt)}</span>
        </p>
      </header>
      {release && (
        <Stepper
          current={active ? 'test' : 'decide'}
          done={active ? ['look', 'code'] : ['look', 'code', 'test']}
          hrefs={{ look: `/compare/${release.build.id}`, code: `/compare/${release.build.id}?step=code`, test: `/compare/${release.build.id}?step=test`, ...(!active && { changes: `/compare/${release.build.id}?step=changes&run=${run.id}` }) }}
          navigate={navigate}
        />
      )}
      {error && <p className="error" role="alert">Connection problem: {error}. Retrying.</p>}

      {active && <RunProgress run={run} onCancel={() => api.cancelRun(run.id).catch((e: Error) => setError(e.message))} />}

      {!active && (
        <>
          {run.source === 'recorded' && <p className="banner">Recorded run from {formatTime(run.createdAt)} — not a live execution</p>}
          {run.error && <p className="error" role="alert">The run ended early: {run.error.message}</p>}
          <ResultSummary run={run} problems={problems} reviews={view.reviews} />
          <TrustStrip run={run} navigate={navigate} />
          {problems.length > 0 && (
            <div className="problems">
              {problems.map((p, n) => <ProblemCard key={p.key} run={run} problem={p} n={n + 1} reviews={view.reviews} onSaved={saved} navigate={navigate} />)}
            </div>
          )}
          {unclear.length > 0 && (
            <section className="report-section" aria-labelledby="unclear-title">
              <h2 id="unclear-title">No clear result</h2>
              <ul className="plain-list">
                {unclear.map((pair) => {
                  const t = translatePair(pair, { flowSteps: flowStepsById(run), task: runFlow(run)?.task });
                  return <li key={pair.profileId}><strong>{profileName(pair)}.</strong> {t?.headline} {t?.userImpact}</li>;
                })}
              </ul>
            </section>
          )}
          {release && (
            <p className="actions"><a className="button" href={`/compare/${release.build.id}?step=changes&run=${run.id}`} onClick={link(`/compare/${release.build.id}?step=changes&run=${run.id}`)}>Next: see what changed <Icon name="right" /></a></p>
          )}
          <section className="report-section limits" aria-labelledby="limits-title">
            <h2 id="limits-title">What this didn’t test</h2>
            <ul className="plain-list">
              {notTried.length > 0 && <li>{notTried.join(', ')}. You can add {notTried.length === 1 ? 'it' : 'them'} when you run the test again.</li>}
              {NOT_TESTED.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </section>
          <details className="fold more-detail">
            <summary>For engineers: every check, step, screenshot and raw error</summary>
            <VerdictHeader run={run} />
            {release && <CodeVersusPeople run={run} buildId={release.build.id} />}
            {needsAttention.map((pair) => <FailureCard key={pair.profileId} run={run} pair={pair} />)}
            {others.map((pair) => <CheckSummaryCard key={pair.profileId} run={run} pair={pair} open={needsAttention.length === 0 && pair === others[0]} />)}
            <AccessibilityTreeChanges run={run} />
            <ResultsMatrix run={run} />
            <RunDetails run={run} />
          </details>
        </>
      )}
    </div>
  );
}
