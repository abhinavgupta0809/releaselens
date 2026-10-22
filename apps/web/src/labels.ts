import type {
  CaptureStage, ComparisonStatus, ReviewAction, ReviewDisposition, Run, RunStage, RunStatus, TaskOutcome,
} from '@releaselens/contracts';

export const COMPARISON_LABEL: Record<ComparisonStatus, string> = {
  observed_regression: 'Observed regression',
  suspected_regression: 'Suspected regression',
  preexisting_failure: 'Pre-existing failure',
  improvement: 'Improvement',
  no_detected_regression: 'No detected regression',
  inconclusive: 'Inconclusive',
};

export const COMPARISON_NOTE: Record<string, string> = {
  infrastructure: 'an app could not be reached or the run was interrupted',
  deployment_changed: 'the candidate build changed during the run',
  flow_compatibility: 'a flow target was missing or ambiguous; not a confirmed user-impact regression',
  unclassified: 'the outcomes did not match a comparison rule',
};

export const OUTCOME_LABEL: Record<TaskOutcome, string> = {
  completed: 'Completed',
  blocked: 'Blocked',
  inconclusive: 'Inconclusive',
  not_executed: 'Not executed',
};

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  queued: 'Queued',
  waiting_for_deployment: 'Waiting for deployment',
  running: 'Running',
  cancelling: 'Cancelling',
  completed: 'All requested work finished',
  partial: 'Partially completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export const STAGE_LABEL: Record<RunStage, string> = {
  queued: 'waiting for the runner',
  executing: 'running the checkout in real browsers',
  comparing: 'comparing outcomes',
  analyzing: 'preparing the explanation',
  finished: 'finished',
};

export const STAGE_CAPTION: Record<CaptureStage, string> = {
  before: 'Before this step',
  after: 'After this step',
  failure: 'At failure',
};

export const DISPOSITIONS: { value: ReviewDisposition; label: string }[] = [
  { value: 'confirmed_regression', label: 'Confirmed regression' },
  { value: 'false_alarm', label: 'False alarm' },
  { value: 'acceptable_change', label: 'Acceptable change' },
  { value: 'needs_investigation', label: 'Needs investigation' },
];

export const ACTIONS: { value: ReviewAction; label: string }[] = [
  { value: 'fix_before_release', label: 'Fix before release' },
  { value: 'backlog', label: 'Backlog' },
  { value: 'no_action', label: 'No action' },
  { value: 'investigate', label: 'Investigate' },
];

export const buildLabel = (id: string) =>
  id === 'baseline' ? 'Baseline build' : id === 'custom' ? 'Candidate' : `Candidate build ${id.replace('cand-', '')}`;

export const candidateLabel = (run: Run) =>
  run.request.target === 'custom' ? 'Candidate' : buildLabel(run.request.candidateBuild);

const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
};

/** One-line description of what a run compared, for run lists. */
export const runSubject = (run: Run) =>
  run.request.target === 'custom'
    ? `${run.request.flow.id}: ${hostOf(run.request.baseline.origin)} → ${hostOf(run.request.candidate.origin)}`
    : buildLabel(run.request.candidateBuild);

export const isActive = (run: Run) => ['queued', 'waiting_for_deployment', 'running', 'cancelling'].includes(run.status);

export const formatTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
};

/** Short human labels for evidence IDs so explanations can link to them. */
export function evidenceLabels(run: Run): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const a of run.artifacts) labels[a.id] = `${a.side} screenshot · ${a.stepId} · ${STAGE_CAPTION[a.stage].toLowerCase()}`;
  for (const pair of run.pairs) {
    for (const attempt of [pair.baseline, pair.candidate]) {
      if (!attempt) continue;
      for (const s of attempt.steps) labels[`obs:${attempt.id}:${s.stepId}`] = `${attempt.side} step ${s.stepId}`;
    }
  }
  return labels;
}

/** DOM anchor for an evidence ID: screenshots and timeline rows. */
export function evidenceAnchor(id: string): string {
  if (id.startsWith('art_')) return `ev-${id}`;
  const [, attemptId = '', stepId = ''] = id.split(':');
  return `obs-${attemptId}-${stepId}`;
}
