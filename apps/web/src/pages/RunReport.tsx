import type { ProfilePair, Run, RunView } from '@releaselens/contracts';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { CoverageSummary } from '../components/CoverageSummary';
import { EvidencePair } from '../components/EvidencePair';
import { ExplanationPanel } from '../components/ExplanationPanel';
import { ObservationPanel } from '../components/ObservationPanel';
import { ReviewPanel } from '../components/ReviewPanel';
import { StepTimeline } from '../components/StepTimeline';
import {
  buildLabel, COMPARISON_LABEL, COMPARISON_NOTE, evidenceLabels, formatTime, isActive, OUTCOME_LABEL, RUN_STATUS_LABEL, STAGE_LABEL,
} from '../labels';

const POLL_MS = 1_000;

function PairSection({ run, pair, view }: { run: Run; pair: ProfilePair; view: RunView }) {
  const labels = useMemo(() => evidenceLabels(run), [run]);
  const finding = run.findings.find((f) => f.profileId === pair.profileId);
  const review = finding ? view.reviews.find((r) => r.findingId === finding.id) ?? null : null;
  const verification = pair.verification === 'emulated_reflow' ? 'Emulation — not native browser zoom'
    : pair.verification === 'verified' ? 'Executed as labelled' : 'Unsupported';

  return (
    <section className="pair" aria-labelledby={`pair-${pair.profileId}`}>
      <h2 id={`pair-${pair.profileId}`}>{pair.label}</h2>
      <p className="tag">{verification}</p>
      {pair.verification === 'unsupported' ? (
        <p>Not executed — unsupported. This profile is excluded from coverage.</p>
      ) : (
        <>
          <p className="outcomes">
            Baseline: <strong>{pair.baseline ? OUTCOME_LABEL[pair.baseline.outcome] : 'Not executed'}</strong> · {buildLabel(run.request.candidateBuild)}:{' '}
            <strong>{pair.candidate ? OUTCOME_LABEL[pair.candidate.outcome] : 'Not executed'}</strong>
            {pair.comparison && (
              <> · Comparison: <strong className={`cmp cmp-${pair.comparison}`}>{COMPARISON_LABEL[pair.comparison]}</strong></>
            )}
            {pair.comparisonNote && <> ({COMPARISON_NOTE[pair.comparisonNote] ?? pair.comparisonNote})</>}
          </p>
          {pair.candidate?.measurements && (
            <p className="note">
              Measured viewport: {pair.candidate.measurements.innerWidth}×{pair.candidate.measurements.innerHeight} CSS px, device pixel ratio{' '}
              {pair.candidate.measurements.devicePixelRatio}, {pair.candidate.measurements.browserVersion}.
            </p>
          )}
          <div className="timelines">
            {pair.baseline && <StepTimeline attempt={pair.baseline} />}
            {pair.candidate && <StepTimeline attempt={pair.candidate} />}
          </div>
          {finding ? (
            <div className="finding">
              <EvidencePair run={run} pair={pair} stepId={finding.stepId} />
              <div className="finding-side">
                <ObservationPanel finding={finding} pair={pair} />
                <ExplanationPanel explanation={finding.explanation} evidenceLabels={labels} />
                <ReviewPanel key={`${finding.id}-${review?.revision ?? 0}`} finding={finding} review={review} />
              </div>
            </div>
          ) : (
            pair.comparison && <EvidencePair run={run} pair={pair} stepId="review-state" />
          )}
        </>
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

  if (!view) return <p>{error ?? 'Loading run…'}</p>;
  const { run } = view;

  return (
    <>
      <p><a href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>← New comparison</a></p>
      <h1>Comparison report</h1>
      {error && <p className="error" role="alert">Connection problem: {error}. Retrying.</p>}
      <dl className="identity">
        <dt>Baseline</dt><dd>{buildLabel('baseline')} (local demo store)</dd>
        <dt>Candidate</dt><dd>{buildLabel(run.request.candidateBuild)} (local demo store)</dd>
        <dt>Flow</dt><dd>checkout-v1 · version {run.request.flowHash.slice(0, 12)}</dd>
        <dt>Run</dt><dd>{run.id} · started {formatTime(run.createdAt)}</dd>
        <dt>Status</dt>
        <dd role="status" aria-live="polite">
          {RUN_STATUS_LABEL[run.status]} — {STAGE_LABEL[run.stage]} · {run.progress.completedExecutions} of {run.progress.totalExecutions} browser executions finished
        </dd>
      </dl>
      {isActive(run) && run.status !== 'cancelling' && (
        <button type="button" className="secondary" onClick={() => api.cancelRun(run.id).catch((e: Error) => setError(e.message))}>
          Cancel run
        </button>
      )}
      <CoverageSummary run={run} />
      {run.pairs.map((pair) => <PairSection key={pair.profileId} run={run} pair={pair} view={view} />)}
    </>
  );
}
