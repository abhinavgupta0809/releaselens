import type { ArtifactRef, ExecutionAttempt, ProfilePair, Run } from '@releaselens/contracts';
import { artifactUrl } from '../api';
import { buildLabel, STAGE_CAPTION } from '../labels';

type Shot = { ref: ArtifactRef; caption: string };

function shotsFor(run: Run, attempt: ExecutionAttempt | null, stepId: string): ArtifactRef[] {
  const ids = attempt?.steps.find((s) => s.stepId === stepId)?.artifactIds ?? [];
  return run.artifacts.filter((a) => ids.includes(a.id));
}

function Figure({ shot, label }: { shot: Shot; label: string }) {
  const { ref } = shot;
  return (
    <figure id={`ev-${ref.id}`} className="shot">
      <img
        src={artifactUrl(ref.id)}
        width={ref.width}
        height={ref.height}
        loading="lazy"
        alt={`${label} · step ${ref.stepId} · ${STAGE_CAPTION[ref.stage].toLowerCase()} · ${ref.width}×${ref.height} viewport screenshot`}
      />
      <figcaption>{shot.caption}</figcaption>
    </figure>
  );
}

/**
 * Baseline and candidate evidence aligned by step ID. For a failed step the
 * candidate's before/failure shots sit beside the baseline's before shot of
 * the same step; the baseline's successful transition is shown separately
 * and labelled as such. Later baseline screens are never used as the pair.
 */
export function EvidencePair({ run, pair, stepId }: { run: Run; pair: ProfilePair; stepId: string }) {
  const cand = shotsFor(run, pair.candidate, stepId);
  const base = shotsFor(run, pair.baseline, stepId);
  const candFailed = pair.candidate?.steps.find((s) => s.stepId === stepId)?.status === 'failed';
  const pick = (refs: ArtifactRef[], stage: ArtifactRef['stage']) => refs.find((r) => r.stage === stage);

  const candidateShots: Shot[] = [];
  const baselineShots: Shot[] = [];
  if (candFailed) {
    const cb = pick(cand, 'before');
    const cf = pick(cand, 'failure');
    const bb = pick(base, 'before');
    const ba = pick(base, 'after');
    if (cb) candidateShots.push({ ref: cb, caption: 'Candidate · before this step' });
    if (cf) candidateShots.push({ ref: cf, caption: 'Candidate · at failure' });
    if (bb) baselineShots.push({ ref: bb, caption: 'Baseline · before this step' });
    if (ba) baselineShots.push({ ref: ba, caption: 'Baseline transition (after this step)' });
  } else {
    const ba = pick(base, 'after');
    const ca = pick(cand, 'after');
    if (ba) baselineShots.push({ ref: ba, caption: 'Baseline · after this step' });
    if (ca) candidateShots.push({ ref: ca, caption: 'Candidate · after this step' });
  }

  return (
    <section className="evidence" aria-label={`Screenshots for step ${stepId}`}>
      <h4>Screenshots · step “{stepId}” · {pair.label}</h4>
      {baselineShots.length + candidateShots.length === 0 && <p className="note">No screenshots were captured for this step.</p>}
      <div className="evidence-grid">
        <div>
          <h5>{buildLabel('baseline')}</h5>
          {baselineShots.map((s) => <Figure key={s.ref.id} shot={s} label="Baseline" />)}
        </div>
        <div>
          <h5>{buildLabel(run.request.candidateBuild)}</h5>
          {candidateShots.map((s) => <Figure key={s.ref.id} shot={s} label="Candidate" />)}
        </div>
      </div>
    </section>
  );
}
