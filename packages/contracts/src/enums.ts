import { z } from 'zod';

// State vocabularies from BUILD_PLAN §6.2. Infrastructure, task behavior,
// comparison, analysis and review are deliberately separate dimensions.
export const RunStatusSchema = z.enum([
  'queued', 'waiting_for_deployment', 'running', 'cancelling', 'completed', 'partial', 'failed', 'cancelled',
]);
export type RunStatus = z.infer<typeof RunStatusSchema>;

export const ExecutionStatusSchema = z.enum([
  'queued', 'running', 'finished', 'infrastructure_error', 'unsupported', 'cancelled',
]);
export type ExecutionStatus = z.infer<typeof ExecutionStatusSchema>;

export const TaskOutcomeSchema = z.enum(['completed', 'blocked', 'inconclusive', 'not_executed']);
export type TaskOutcome = z.infer<typeof TaskOutcomeSchema>;

export const ComparisonStatusSchema = z.enum([
  'observed_regression', 'suspected_regression', 'preexisting_failure',
  'improvement', 'no_detected_regression', 'inconclusive',
]);
export type ComparisonStatus = z.infer<typeof ComparisonStatusSchema>;

export const AnalysisStatusSchema = z.enum(['pending', 'complete', 'unavailable', 'invalid']);
export type AnalysisStatus = z.infer<typeof AnalysisStatusSchema>;

export const ReviewDispositionSchema = z.enum([
  'confirmed_regression', 'acceptable_change', 'false_alarm', 'needs_investigation',
]);
export type ReviewDisposition = z.infer<typeof ReviewDispositionSchema>;

export const ReviewActionSchema = z.enum(['fix_before_release', 'backlog', 'no_action', 'investigate']);
export type ReviewAction = z.infer<typeof ReviewActionSchema>;

// keyboard was added after the first manifests were written; older runs simply never list it.
export const ProfileIdSchema = z.enum(['standard', 'keyboard', 'reflow320', 'zoom300', 'zoom400', 'pointer_cancel', 'double_press', 'small_screen']);
export type ProfileId = z.infer<typeof ProfileIdSchema>;

export const ProfileVerificationSchema = z.enum(['verified', 'emulated_reflow', 'unsupported']);
export type ProfileVerification = z.infer<typeof ProfileVerificationSchema>;

// cand-08 to cand-21 are the demo scenario builds (decision 0012). IDs stay opaque: nothing here says what changed.
export const BuildIdSchema = z.enum([
  'baseline', 'cand-01', 'cand-02', 'cand-03', 'cand-04', 'cand-05', 'cand-06', 'cand-07',
  'cand-08', 'cand-09', 'cand-10', 'cand-11', 'cand-12', 'cand-13', 'cand-14', 'cand-15',
  'cand-16', 'cand-17', 'cand-18', 'cand-19', 'cand-20', 'cand-21',
]);
export type BuildId = z.infer<typeof BuildIdSchema>;

export const CandidateBuildIdSchema = BuildIdSchema.exclude(['baseline']);
export type CandidateBuildId = z.infer<typeof CandidateBuildIdSchema>;

// Prepared demo flows. checkout-v1 was the only one before decision 0012; older manifests list only it.
export const DemoFlowIdSchema = z.enum(['checkout-v1', 'booking-v1', 'signup-v1']);
export type DemoFlowId = z.infer<typeof DemoFlowIdSchema>;

export const SideSchema = z.enum(['baseline', 'candidate']);
export type Side = z.infer<typeof SideSchema>;

export const CaptureStageSchema = z.enum(['before', 'after', 'failure']);
export type CaptureStage = z.infer<typeof CaptureStageSchema>;

export const RunStageSchema = z.enum(['queued', 'executing', 'comparing', 'analyzing', 'finished']);
export type RunStage = z.infer<typeof RunStageSchema>;

export const ExplanationProvenanceSchema = z.enum(['live_ai', 'saved_ai', 'deterministic', 'unavailable']);
export type ExplanationProvenance = z.infer<typeof ExplanationProvenanceSchema>;

export const FailureReasonSchema = z.enum([
  'target_disabled', 'target_hidden', 'target_missing', 'target_ambiguous',
  'action_timeout', 'assertion_timeout', 'navigation_error', 'browser_error', 'cancelled',
  // Keyboard profile (decision 0007). Reachability and key activation are separate observations;
  // an action with no defined keyboard semantics is unsupported, never a pointer fallback.
  'not_keyboard_reachable', 'not_keyboard_activatable', 'unsupported_action',
  // Pointer-cancellation profile (decision 0009, WCAG 2.5.2): a press released off the control still acted.
  'pointer_not_cancellable',
  // Decision 0017: another element takes the press meant for the control; the same request left the browser twice.
  'target_covered', 'repeated_submission',
]);
export type FailureReason = z.infer<typeof FailureReasonSchema>;
