import { checkState, type PlainEnglishFailure, profilePhrase, translatePair } from '@releaselens/analysis/plain-english';
import type { ProfilePair, Run } from '@releaselens/contracts';
import { useMemo } from 'react';
import { COMPARISON_LABEL, COMPARISON_NOTE, evidenceLabels, flowStepsById, isActive, profileName, runFlow } from '../labels';
import { CheckTag } from './CheckTag';
import { EvidencePair } from './EvidencePair';
import { HowTested, TrackRecord } from './HowTested';
import { ExplanationPanel } from './ExplanationPanel';
import { ObservationPanel } from './ObservationPanel';
import { Replay } from './Replay';
import { ReplayOrTry } from './ReplayOrTry';
import { StepTimeline } from './StepTimeline';

export const verificationText = (pair: ProfilePair) =>
  pair.verification === 'emulated_reflow' ? 'Emulation — not native browser zoom'
    : pair.verification === 'verified' ? 'Executed as labelled' : 'Unsupported';

/** Visible technical labels: the deterministic comparison rule and how the profile ran. */
function RuleLine({ pair }: { pair: ProfilePair }) {
  return (
    <p className="rule-line">
      {pair.comparison && (
        <>Comparison rule: <strong className={`cmp cmp-${pair.comparison}`}>{COMPARISON_LABEL[pair.comparison]}</strong>
          {pair.comparisonNote && <> ({COMPARISON_NOTE[pair.comparisonNote] ?? pair.comparisonNote})</>} · </>
      )}
      <span className="tag">{verificationText(pair)}</span>
    </p>
  );
}

/** Controls under the 24px WCAG 2.5.8 minimum on the new version. A measurement, never a pass or fail. */
function SmallTargets({ pair }: { pair: ProfilePair }) {
  const small = (pair.candidate?.steps ?? []).filter((s) => s.targetSize?.belowMinimum);
  if (small.length === 0) return null;
  return (
    <ul className="small-targets" aria-label="Small controls measured">
      {small.map((s) => (
        <li key={s.stepId}>
          Step “{s.stepId}”: the control is {Math.round(s.targetSize!.width)}×{Math.round(s.targetSize!.height)} px, under the 24×24 px minimum (WCAG 2.5.8)
          {s.targetSize!.spacing === 'clear' ? ', though it has enough space around it' : ''}. Small controls are harder to hit with shaky hands. Measured only; it doesn’t change the result.
        </li>
      ))}
    </ul>
  );
}

function ForEngineers({ run, pair, t }: { run: Run; pair: ProfilePair; t: PlainEnglishFailure | null }) {
  const finding = run.findings.find((f) => f.profileId === pair.profileId);
  const m = pair.candidate?.measurements;
  return (
    <details className="engineers">
      <summary>For engineers: recorded errors and step timelines</summary>
      <div className="engineers-body">
        {t && t.technical.length > 0 && (
          <dl className="tech-records">
            {t.technical.map((r) => (
              <div key={`${r.side}-${r.stepId}`} className="tech-record">
                <dt>{r.side === 'baseline' ? 'Old (baseline)' : 'New (candidate)'}{r.stepId && <> · step <code>{r.stepId}</code> ({r.stepType}) · {r.status.replace('_', ' ')}</>}</dt>
                {r.reason && <dd>Reason: <code>{r.reason}</code></dd>}
                {r.message && <dd><pre className="raw-error">{r.message}</pre></dd>}
                {r.targetFacts && (
                  <dd>Target facts: <code>{JSON.stringify({ matchCount: r.targetFacts.matchCount, hiddenMatchCount: r.targetFacts.hiddenMatchCount, visible: r.targetFacts.visible, enabled: r.targetFacts.enabled })}</code></dd>
                )}
                {r.keyboard != null && <dd>Keyboard evidence: <pre className="raw-error">{JSON.stringify(r.keyboard, null, 2)}</pre></dd>}
                {r.pointerCancellation != null && <dd>Pointer slide-off probe (WCAG 2.5.2): <pre className="raw-error">{JSON.stringify(r.pointerCancellation, null, 2)}</pre></dd>}
                {r.targetSize != null && <dd>Target size (WCAG 2.5.8 measurement, evidence only): <pre className="raw-error">{JSON.stringify(r.targetSize, null, 2)}</pre></dd>}
                {r.attemptError && <dd>Runner error: <pre className="raw-error">{r.attemptError.code}: {r.attemptError.message}</pre></dd>}
              </div>
            ))}
          </dl>
        )}
        {finding && <ObservationPanel finding={finding} pair={pair} />}
        {m && (
          <p className="note">
            Measured viewport: {m.innerWidth}×{m.innerHeight} CSS px, device pixel ratio {m.devicePixelRatio}, {m.browserVersion}.
          </p>
        )}
        {[pair.baseline, pair.candidate].map((a) => a && (a.blockedOrigins?.length ?? 0) > 0 && (
          <p key={a.side} className="note">
            {a.side === 'baseline' ? 'Baseline' : 'Candidate'}: requests to {a.blockedOrigins!.join(', ')} were blocked because the run did
            not allow them. If the page needs them, the result may reflect the block rather than the app.
          </p>
        ))}
        <div className="timelines">
          {pair.baseline && <StepTimeline attempt={pair.baseline} />}
          {pair.candidate && <StepTimeline attempt={pair.candidate} />}
        </div>
      </div>
    </details>
  );
}

/**
 * One check that needs attention: the plain-English headline, user impact,
 * old vs new screenshots, the explanation with its provenance, and the raw
 * records folded away for engineers.
 */
export function FailureCard({ run, pair, navigate }: { run: Run; pair: ProfilePair; navigate?: (path: string) => void }) {
  const labels = useMemo(() => evidenceLabels(run), [run]);
  const flow = runFlow(run);
  const active = isActive(run);
  const t = translatePair(pair, { flowSteps: flowStepsById(run), task: flow?.task, runActive: active });
  const finding = run.findings.find((f) => f.profileId === pair.profileId);
  const state = checkState(pair, active);
  const headingId = `pair-${pair.profileId}`;

  return (
    <section className={`check-card card-${state}`} aria-labelledby={headingId}>
      <header className="card-head">
        <CheckTag state={state} />
        <h3 id={headingId}><span className="visually-hidden">{pair.label}: </span>{profileName(pair)}</h3>
      </header>
      <p className="technical-label">{pair.label}</p>
      {t && <p className="card-headline">{t.headline}</p>}
      {pair.baseline && pair.candidate && <ReplayOrTry run={run} pair={pair} />}
      <div className="saw-and-ai">
        <div className="saw">
          <h4>What the browser saw</h4>
          <RuleLine pair={pair} />
          {t?.evidenceNote && <p className="evidence-note">{t.evidenceNote}</p>}
          <SmallTargets pair={pair} />
          {t && (
            <div className="impact">
              <h4>What this means for users</h4>
              <p>{t.userImpact}</p>
            </div>
          )}
        </div>
        <div className="ai">
      {finding ? (
        <ExplanationPanel explanation={finding.explanation} evidenceLabels={labels} />
      ) : (
        state !== 'not_supported' && (
          <p className="note">No explanation for this check. Explanations are prepared only when the comparison records a failure on the new version (a new problem, or one that was already broken).</p>
        )
      )}
        </div>
      </div>
      {state !== 'not_supported' && pair.baseline && pair.candidate && (
        <div className="trust">
          <HowTested run={run} pair={pair} finding={finding} />
          <TrackRecord run={run} pair={pair} finding={finding} navigate={navigate} />
        </div>
      )}
      {t?.stepId && (pair.baseline || pair.candidate) && (
        <details className="more-shots">
          <summary>All screenshots for this step</summary>
          <EvidencePair run={run} pair={pair} stepId={t.stepId} />
        </details>
      )}
      {state !== 'not_supported' && <ForEngineers run={run} pair={pair} t={t} />}
    </section>
  );
}

/** A check that passed or could not be supported: compact, with screenshots on request. */
export function CheckSummaryCard({ run, pair, open = false }: { run: Run; pair: ProfilePair; open?: boolean }) {
  const active = isActive(run);
  const state = checkState(pair, active);
  const headingId = `pair-${pair.profileId}`;
  const finalStep = pair.candidate?.steps.at(-1)?.stepId;
  const t = state === 'not_supported' ? translatePair(pair) : null;
  return (
    <section className={`check-card check-compact card-${state}`} aria-labelledby={headingId}>
      <header className="card-head">
        <CheckTag state={state} />
        <h3 id={headingId}><span className="visually-hidden">{pair.label}: </span>{profileName(pair)}</h3>
      </header>
      <RuleLine pair={pair} />
      {state === 'passed' && pair.candidate && (
        <p>
          The new version finished all {pair.candidate.steps.length} steps using {profilePhrase(pair)}
          {pair.baseline?.outcome === 'completed' ? ', and so did the old version.' : '. The old version did not.'}
        </p>
      )}
      {state === 'running' && <p>Waiting for results.</p>}
      {t && (
        <>
          <p>{t.headline}</p>
          <p className="note">{t.userImpact}</p>
        </>
      )}
      {state === 'passed' && finalStep && (
        <details className="engineers" open={open}>
          <summary>Replay, screenshots and step timelines</summary>
          <div className="engineers-body">
            <Replay run={run} pair={pair} />
            <EvidencePair run={run} pair={pair} stepId={finalStep} />
            <div className="timelines">
              {pair.baseline && <StepTimeline attempt={pair.baseline} />}
              {pair.candidate && <StepTimeline attempt={pair.candidate} />}
            </div>
          </div>
        </details>
      )}
    </section>
  );
}
