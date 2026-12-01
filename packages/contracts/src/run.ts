import { z } from 'zod';
import { FindingAnalysisSchema } from './analysis';
import {
  AnalysisStatusSchema, BuildIdSchema, CandidateBuildIdSchema, CaptureStageSchema, ComparisonStatusSchema, DemoFlowIdSchema,
  ExecutionStatusSchema, ExplanationProvenanceSchema, FailureReasonSchema, ProfileIdSchema,
  ProfileVerificationSchema, RunStageSchema, RunStatusSchema, SideSchema, TaskOutcomeSchema,
} from './enums';
import { FlowSchema } from './flow';

const Timestamp = z.string();
const ErrorInfo = z.object({ code: z.string(), message: z.string() });

export const TargetFactsSchema = z.object({
  matchCount: z.number().int(),
  hiddenMatchCount: z.number().int(),
  visible: z.boolean().nullable(),
  enabled: z.boolean().nullable(),
  boundingBox: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).nullable(),
});
export type TargetFacts = z.infer<typeof TargetFactsSchema>;

// Where focus was after one key press (decision 0007). Role and name are
// Playwright's accessibility-tree reading of the focused element; they say
// what an assistive technology would be told, not that one was used.
export const FocusStopSchema = z.object({
  key: z.enum(['Tab', 'Shift+Tab']),
  role: z.string().nullable(),
  name: z.string().nullable(),
  // false when no element held focus (the document body, or focus left the page between tab cycles).
  hasFocus: z.boolean(),
  isTarget: z.boolean(),
});
export type FocusStop = z.infer<typeof FocusStopSchema>;

export const KeyboardEvidenceSchema = z.object({
  // The executor currently traverses forward only (tab order wraps); 'backward' is reserved for Shift+Tab traversal.
  direction: z.enum(['forward', 'backward']),
  maxPresses: z.number().int(),
  // Every focus stop in order, including the target when it was reached.
  focusSequence: z.array(FocusStopSchema),
  reachedTarget: z.boolean(),
  // Why traversal stopped: the target held focus, focus cycled back to its first stop, or the press budget ran out.
  stoppedBy: z.enum(['reached', 'cycle', 'budget']),
  activationKey: z.enum(['Enter', 'Space']).nullable(),
  // What the page did after the activation key, observed read-only. null when no key was pressed.
  // content_change: the page's accessibility tree changed; state_change: a checkbox's checked state changed.
  activationEffect: z.enum(['navigation', 'content_change', 'state_change', 'none']).nullable(),
});
export type KeyboardEvidence = z.infer<typeof KeyboardEvidenceSchema>;

// WCAG 2.2 SC 2.5.8 Target Size (Minimum) measurement. Evidence only: it never fails a step.
export const TargetSizeSchema = z.object({
  width: z.number(),
  height: z.number(),
  minimumCssPx: z.literal(24),
  belowMinimum: z.boolean(),
  // Spacing exception: an undersized target passes if a 24 px circle centred on it intersects
  // no other target and no other undersized target's circle. null when the target is not undersized.
  spacing: z.enum(['clear', 'overlaps']).nullable(),
  // The inline, user-agent, equivalent and essential exceptions need human judgement; never evaluated here.
  exceptionsNotEvaluated: z.array(z.enum(['inline', 'user_agent_control', 'equivalent', 'essential'])),
});
export type TargetSize = z.infer<typeof TargetSizeSchema>;

// WCAG 2.2 SC 2.5.2 Pointer Cancellation probe (decision 0009): a real press on the control's
// centre, the pointer moved off it, and a release outside it. effect is what the page did,
// observed read-only, measured against a snapshot taken with the pointer already at the release point.
const Point = z.object({ x: z.number(), y: z.number() });
export const PointerCancellationSchema = z.object({
  pressedAt: Point,
  releasedAt: Point,
  effect: z.enum(['navigation', 'content_change', 'state_change', 'none']),
  // When effect is not none: whether the page acted during press-and-slide (before release) or on the release
  // outside the control. Absent when nothing happened, and on probes recorded before this field existed.
  actedOn: z.enum(['press', 'release_outside']).optional(),
});
export type PointerCancellation = z.infer<typeof PointerCancellationSchema>;

// Decision 0017: what the browser sent when the task's last control was pressed twice quickly (the most repeated
// request that isn't a plain page load). Evidence about the browser, not about what a server did with it.
export const DoublePressSchema = z.object({ sent: z.number().int().min(0), method: z.string().nullable(), path: z.string().nullable() });
export type DoublePress = z.infer<typeof DoublePressSchema>;

// What the browser exposes to assistive technology at a checkpoint (decision 0010): Playwright's
// ariaSnapshot of the page body, read-only. Evidence for an old-vs-new diff; it is not a screen-reader test.
export const MAX_TREE_CHARS = 40_000;
export const AccessibilityTreeSchema = z.object({
  snapshot: z.string().max(MAX_TREE_CHARS),
  truncated: z.boolean(),
});
export type AccessibilityTree = z.infer<typeof AccessibilityTreeSchema>;

export const StepObservationSchema = z.object({
  stepId: z.string(),
  stepType: z.string(),
  status: z.enum(['passed', 'failed', 'not_executed']),
  startedAt: Timestamp.nullable(),
  durationMs: z.number().nullable(),
  url: z.string().nullable(),
  failure: z.object({ reason: FailureReasonSchema, message: z.string() }).nullable(),
  targetFacts: TargetFactsSchema.nullable(),
  artifactIds: z.array(z.string()),
  // Absent on manifests written before decision 0007 and on steps the keyboard profile did not traverse.
  keyboard: KeyboardEvidenceSchema.optional(),
  // Absent on manifests written before decision 0007 and on steps without an acted-on target.
  targetSize: TargetSizeSchema.optional(),
  // Where the control was when the step was about to use it (decision 0014). For drawing only: it decides nothing and isn't sent to a model.
  targetBox: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional(),
  // Absent on manifests written before decision 0009 and outside the pointer-cancellation profile.
  pointerCancellation: PointerCancellationSchema.optional(),
  // Only on the last press of the double-press profile (decision 0017).
  doublePress: DoublePressSchema.optional(),
  // Absent on manifests written before decision 0010 and on steps other than checkpoints.
  accessibilityTree: AccessibilityTreeSchema.optional(),
});
export type StepObservation = z.infer<typeof StepObservationSchema>;

export const ProfileMeasurementSchema = z.object({
  innerWidth: z.number(),
  innerHeight: z.number(),
  outerWidth: z.number(),
  outerHeight: z.number(),
  devicePixelRatio: z.number(),
  visualViewportScale: z.number().nullable(),
  screenshotWidth: z.number(),
  screenshotHeight: z.number(),
  browserVersion: z.string(),
  // Real browser zoom (decision 0016). Absent on every other profile and on older manifests.
  zoom: z.object({ requested: z.number(), reported: z.number(), widthAt100: z.number(), widthZoomed: z.number() }).optional(),
});
export type ProfileMeasurement = z.infer<typeof ProfileMeasurementSchema>;

// A custom target (decision 0004) has no demo build; its candidate side records 'custom'.
export const AttemptBuildIdSchema = z.union([BuildIdSchema, z.literal('custom')]);
export type AttemptBuildId = z.infer<typeof AttemptBuildIdSchema>;

export const ExecutionAttemptSchema = z.object({
  id: z.string(),
  side: SideSchema,
  buildId: AttemptBuildIdSchema,
  origin: z.string(),
  status: ExecutionStatusSchema,
  outcome: TaskOutcomeSchema,
  startedAt: Timestamp,
  finishedAt: Timestamp.nullable(),
  fixtureSessionId: z.string().nullable(),
  observedBuildBefore: z.string().nullable(),
  observedBuildAfter: z.string().nullable(),
  measurements: ProfileMeasurementSchema.nullable(),
  steps: z.array(StepObservationSchema),
  error: ErrorInfo.nullable(),
  // Distinct origins whose requests the egress rule aborted. Absent on manifests written before it was recorded.
  blockedOrigins: z.array(z.string()).optional(),
});
export type ExecutionAttempt = z.infer<typeof ExecutionAttemptSchema>;

export const ProfilePairSchema = z.object({
  profileId: ProfileIdSchema,
  verification: ProfileVerificationSchema,
  label: z.string(),
  baseline: ExecutionAttemptSchema.nullable(),
  candidate: ExecutionAttemptSchema.nullable(),
  comparison: ComparisonStatusSchema.nullable(),
  comparisonNote: z.string().nullable(),
});
export type ProfilePair = z.infer<typeof ProfilePairSchema>;

export const ArtifactRefSchema = z.object({
  id: z.string(),
  runId: z.string(),
  kind: z.literal('screenshot'),
  side: SideSchema,
  stepId: z.string(),
  profileId: ProfileIdSchema,
  stage: CaptureStageSchema,
  sha256: z.string(),
  width: z.number(),
  height: z.number(),
  contentType: z.literal('image/png'),
  createdAt: Timestamp,
});
export type ArtifactRef = z.infer<typeof ArtifactRefSchema>;

export const ExplanationSchema = z.object({
  provenance: ExplanationProvenanceSchema,
  status: AnalysisStatusSchema,
  summary: z.string().nullable(),
  analysis: FindingAnalysisSchema.nullable(),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  unavailableReason: z.string().nullable(),
  validationErrors: z.array(z.string()),
  createdAt: Timestamp,
});
export type Explanation = z.infer<typeof ExplanationSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  profileId: ProfileIdSchema,
  stepId: z.string(),
  comparison: ComparisonStatusSchema,
  evidenceIds: z.array(z.string()),
  explanation: ExplanationSchema,
});
export type Finding = z.infer<typeof FindingSchema>;

const RequestedProfilesSchema = z
  .array(ProfileIdSchema)
  .min(1)
  .max(ProfileIdSchema.options.length)
  .refine((p) => new Set(p).size === p.length, { message: 'profiles must be unique' });

export const CreateDemoRunInputSchema = z.strictObject({
  target: z.literal('demo').optional(),
  candidateBuild: CandidateBuildIdSchema,
  flowId: DemoFlowIdSchema,
  profiles: RequestedProfilesSchema,
});
export type CreateDemoRunInput = z.infer<typeof CreateDemoRunInputSchema>;

// Shape only. Scheme, allowlist and resolved-address checks need DNS and the
// API's configuration, so the API applies them before a run is created.
const TargetUrlSchema = z.string().trim().min(1).max(300);

export const CreateCustomRunInputSchema = z.strictObject({
  target: z.literal('custom'),
  baselineUrl: TargetUrlSchema,
  candidateUrl: TargetUrlSchema,
  // Extra origins each side's page may load from (for example its own API host).
  baselineAlsoAllow: z.array(TargetUrlSchema).max(10).default([]),
  candidateAlsoAllow: z.array(TargetUrlSchema).max(10).default([]),
  flow: FlowSchema,
  profiles: RequestedProfilesSchema,
});
export type CreateCustomRunInput = z.infer<typeof CreateCustomRunInputSchema>;

export const CreateRunInputSchema = z.union([CreateCustomRunInputSchema, CreateDemoRunInputSchema]);
export type CreateRunInput = z.infer<typeof CreateRunInputSchema>;

const TargetSideSchema = z.object({ origin: z.string(), alsoAllow: z.array(z.string()) });

export const DemoRunRequestSchema = z.object({
  // Manifests written before custom targets have no target field; they are demo runs.
  target: z.literal('demo').optional(),
  candidateBuild: CandidateBuildIdSchema,
  flowId: DemoFlowIdSchema,
  profiles: z.array(ProfileIdSchema),
  flowHash: z.string(),
});

// The flow is stored with the run so the report and evidence always match what ran.
// Fixture values are never stored here: they are read from local files at run time.
export const CustomRunRequestSchema = z.object({
  target: z.literal('custom'),
  baseline: TargetSideSchema,
  candidate: TargetSideSchema,
  flow: FlowSchema,
  profiles: z.array(ProfileIdSchema),
  flowHash: z.string(),
});
export type CustomRunRequest = z.infer<typeof CustomRunRequestSchema>;

export const RunSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string(),
  projectId: z.literal('demo'),
  source: z.enum(['live', 'recorded']),
  status: RunStatusSchema,
  stage: RunStageSchema,
  progress: z.object({ completedExecutions: z.number().int(), totalExecutions: z.number().int() }),
  createdAt: Timestamp,
  updatedAt: Timestamp,
  request: z.union([CustomRunRequestSchema, DemoRunRequestSchema]),
  pairs: z.array(ProfilePairSchema),
  artifacts: z.array(ArtifactRefSchema),
  // The latest real screenshot while the run executes (decision 0014); null once it stops. Absent on older manifests.
  live: z.object({ profileId: ProfileIdSchema, side: SideSchema, stepId: z.string(), artifactId: z.string(), width: z.number(), height: z.number() }).nullable().optional(),
  findings: z.array(FindingSchema),
  error: ErrorInfo.nullable(),
});
export type Run = z.infer<typeof RunSchema>;
