import { z } from 'zod';
import { FindingAnalysisSchema } from './analysis';
import {
  AnalysisStatusSchema, BuildIdSchema, CandidateBuildIdSchema, CaptureStageSchema, ComparisonStatusSchema,
  ExecutionStatusSchema, ExplanationProvenanceSchema, FailureReasonSchema, ProfileIdSchema,
  ProfileVerificationSchema, RunStageSchema, RunStatusSchema, SideSchema, TaskOutcomeSchema,
} from './enums';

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
});
export type ProfileMeasurement = z.infer<typeof ProfileMeasurementSchema>;

export const ExecutionAttemptSchema = z.object({
  id: z.string(),
  side: SideSchema,
  buildId: BuildIdSchema,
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

export const CreateRunInputSchema = z.strictObject({
  candidateBuild: CandidateBuildIdSchema,
  flowId: z.literal('checkout-v1'),
  profiles: z
    .array(ProfileIdSchema)
    .min(1)
    .max(3)
    .refine((p) => new Set(p).size === p.length, { message: 'profiles must be unique' }),
});
export type CreateRunInput = z.infer<typeof CreateRunInputSchema>;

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
  request: z.object({
    candidateBuild: CandidateBuildIdSchema,
    flowId: z.literal('checkout-v1'),
    profiles: z.array(ProfileIdSchema),
    flowHash: z.string(),
  }),
  pairs: z.array(ProfilePairSchema),
  artifacts: z.array(ArtifactRefSchema),
  findings: z.array(FindingSchema),
  error: ErrorInfo.nullable(),
});
export type Run = z.infer<typeof RunSchema>;
