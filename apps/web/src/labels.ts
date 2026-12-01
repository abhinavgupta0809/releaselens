import type { AnyFailureReason, CheckState } from '@releaselens/analysis/plain-english';
import {
  type CaptureStage, type ComparisonStatus, type Flow, FlowSchema, type ProfileId, type ProfilePair, type ReviewAction, type ReviewDisposition,
  type Run, type RunStage, type RunStatus, SCENARIOS, type Step, type TaskOutcome,
} from '@releaselens/contracts';
import type { IconName } from './components/Icon';
import bookingFlowJson from '../../../fixtures/flows/booking-v1.json';
import checkoutFlowJson from '../../../fixtures/flows/checkout-v1.json';
import signupFlowJson from '../../../fixtures/flows/signup-v1.json';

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
  unsupported_action: 'a step cannot be performed with this profile yet; not supported, not failed',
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
  executing: 'running the task in real browsers',
  comparing: 'comparing outcomes',
  analyzing: 'preparing the explanation',
  finished: 'finished',
};

export const STAGE_CAPTION: Record<CaptureStage, string> = {
  before: 'Before this step',
  after: 'After this step',
  failure: 'At failure',
};

// Contract values are fixed; only the wording around them is PM-facing.
export const DISPOSITIONS: { value: ReviewDisposition; label: string; hint: string }[] = [
  { value: 'confirmed_regression', label: 'Confirmed regression', hint: 'The problem is real in the new version.' },
  { value: 'false_alarm', label: 'False alarm', hint: 'The test got it wrong; people are not affected.' },
  { value: 'acceptable_change', label: 'Acceptable change', hint: 'It changed on purpose and that is fine.' },
  { value: 'needs_investigation', label: 'Needs investigation', hint: 'Not sure yet; someone needs to look.' },
];

export const ACTIONS: { value: ReviewAction; label: string; hint: string }[] = [
  { value: 'fix_before_release', label: 'Fix before release', hint: 'Hold the release until this is fixed.' },
  { value: 'backlog', label: 'Backlog', hint: 'Release, and fix it later.' },
  { value: 'no_action', label: 'No action', hint: 'Nothing to do.' },
  { value: 'investigate', label: 'Investigate', hint: 'Find out more before deciding.' },
];

/** "Shop · Next release A" for the demo scenario builds (decision 0012), null for any other build. */
const scenarioBuildLabel = (id: string): string | null => {
  for (const s of SCENARIOS) {
    const build = s.builds.find((b) => b.id === id);
    if (build) return `${s.name} · ${build.label}`;
  }
  return null;
};

// What a viewer who has never heard of a pointer profile sees. The full
// technical label always stays next to it or one click away.
export const PROFILE_PLAIN: Partial<Record<ProfileId, { name: string; hint: string }>> = {
  standard: { name: 'Clicking', hint: 'A mouse on a laptop-sized screen' },
  small_screen: { name: 'Small screen', hint: 'A phone-sized window' },
  keyboard: { name: 'No mouse', hint: 'Only Tab and Enter' },
  double_press: { name: 'Presses twice', hint: 'A shaky hand or an impatient click' },
  pointer_cancel: { name: 'Finger or mouse slips off', hint: 'Matters for people whose hands shake' },
  reflow320: { name: 'Very narrow screen', hint: '320px wide' },
  zoom300: { name: 'Zoomed in to 300%', hint: 'Low vision, using the browser’s own zoom' },
  zoom400: { name: 'Zoomed in to 400%', hint: 'Low vision; leaves 320 px, the width WCAG’s reflow rule uses' },
};
export const profileName = (p: Pick<ProfilePair, 'profileId' | 'label'>) => PROFILE_PLAIN[p.profileId]?.name ?? profileShort(p.label);

export const buildLabel = (id: string) =>
  id === 'baseline' ? 'Live today' : id === 'custom' ? 'Candidate' : scenarioBuildLabel(id) ?? `Candidate build ${id.replace('cand-', '')}`;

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

// ---------------------------------------------------------------------------
// PM-facing labels (results view). State is always text plus an icon shape,
// never colour alone. There is deliberately no "ready to release" state.

export const CHECK_TAG: Record<CheckState, { icon: IconName; label: string }> = {
  passed: { icon: 'check', label: 'Passed' },
  new_problem: { icon: 'cross', label: 'Failed: new problem' },
  already_broken: { icon: 'cross', label: 'Failed on both (already broken)' },
  needs_look: { icon: 'question', label: 'Needs a look' },
  couldnt_run: { icon: 'alert', label: "Couldn't run" },
  not_supported: { icon: 'minus', label: 'Not supported' },
  running: { icon: 'dots', label: 'Running' },
};

export const FAILURE_SHORT: Record<AnyFailureReason, string> = {
  target_disabled: 'disabled',
  target_hidden: 'not visible',
  target_missing: 'not found',
  target_ambiguous: 'more than one match',
  action_timeout: 'timed out',
  assertion_timeout: 'never appeared',
  navigation_error: "page didn't load",
  browser_error: 'browser error',
  cancelled: 'cancelled',
  not_keyboard_reachable: 'Tab never reached it',
  not_keyboard_activatable: 'Enter/Space did nothing',
  unsupported_action: 'not supported',
  pointer_not_cancellable: 'acted on press',
  target_covered: 'covered by something else',
  repeated_submission: 'sent more than once',
};

// The prepared demo flows give element names for demo runs. Custom runs carry
// their own flow in the request.
const DEMO_FLOWS = new Map<string, Flow>([checkoutFlowJson, bookingFlowJson, signupFlowJson].flatMap((json) => {
  const parsed = FlowSchema.safeParse(json);
  return parsed.success ? [[parsed.data.id, parsed.data] as const] : [];
}));

export const runFlow = (run: Run): Flow | null =>
  run.request.target === 'custom' ? run.request.flow : DEMO_FLOWS.get(run.request.flowId) ?? null;

export const testCaseName = (run: Run) => runFlow(run)?.name ?? (run.request.target === 'custom' ? run.request.flow.id : run.request.flowId);

export const flowStepsById = (run: Run): Record<string, Step> =>
  Object.fromEntries((runFlow(run)?.steps ?? []).map((s) => [s.id, s]));

/** Step IDs in flow order; falls back to the recorded attempts when the flow is unknown. */
export function stepOrder(run: Run): string[] {
  const flow = runFlow(run);
  if (flow) return flow.steps.map((s) => s.id);
  const ids: string[] = [];
  for (const p of run.pairs) for (const a of [p.baseline, p.candidate]) for (const s of a?.steps ?? []) if (!ids.includes(s.stepId)) ids.push(s.stepId);
  return ids;
}

/** A short profile name for table headers: the part of the label before the first "·" or "—". */
export const profileShort = (label: string) => label.split(/\s[·—]\s/)[0]!.trim();

/** One sentence a newcomer understands, from the recorded comparison only. Null when nothing new failed. */
export function plainHeadline(run: Run): string | null {
  const broken = run.pairs.filter((p) => p.comparison === 'observed_regression').map((p) => p.profileId);
  if (broken.length === 0) return null;
  const task = runFlow(run)?.name;
  const build = run.request.target === 'custom' ? null : run.request.candidateBuild;
  const scenario = SCENARIOS.find((s) => s.builds.some((b) => b.id === build));
  const finish = scenario ? scenario.task.charAt(0).toLowerCase() + scenario.task.slice(1) : task ? `finish “${task}”` : 'finish the task';
  if (broken.includes('standard')) return `People can’t ${finish} on the next release, even with a mouse.`;
  const who = [
    broken.some((p) => p === 'small_screen' || p === 'reflow320') && 'on a small screen',
    broken.some((p) => p === 'zoom300' || p === 'zoom400') && 'zoomed in',
    broken.includes('keyboard') && 'without a mouse',
  ].filter(Boolean).join(' or ');
  const parts = [
    who && `People ${who} can’t ${finish} on the next release.`,
    broken.includes('double_press') && 'Pressing twice sends it twice on the next release.',
    broken.includes('pointer_cancel') && 'A press made by mistake can’t be cancelled on the next release.',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : 'A check that worked on the live version failed on the next release.';
}
