import { z } from 'zod';
import { ProfileIdSchema } from './enums';

// Model output contract (BUILD_PLAN §10.3). Bounds keep the explanation short;
// angle brackets are rejected so no HTML reaches the report.
const Text = (max: number) =>
  z.string().max(max).refine((s) => !/[<>]/.test(s), { message: 'HTML is not allowed' });
const EvidenceIds = z.array(z.string().min(1)).max(12);

export const FindingAnalysisSchema = z.strictObject({
  schemaVersion: z.literal(1),
  title: Text(120),
  stepId: z.string().min(1),
  profileId: ProfileIdSchema,
  proposedCategory: z.enum(['task_blocker', 'task_degradation', 'accessibility_change', 'visual_change', 'insufficient_evidence']),
  summary: Text(500),
  observations: z.array(z.strictObject({ text: Text(600), evidenceIds: EvidenceIds.min(1) })).max(6),
  userImpact: z.strictObject({
    statement: Text(600),
    affectedCondition: Text(600),
    proposedImpact: z.enum(['blocked', 'degraded', 'unclear', 'none']),
    evidenceIds: EvidenceIds,
  }),
  suggestedCause: z
    .strictObject({ statement: Text(600), codeEvidenceIds: EvidenceIds, status: z.literal('hypothesis') })
    .nullable(),
  uncertainties: z.array(Text(600)).max(4),
  nextChecks: z.array(Text(600)).max(4),
});
export type FindingAnalysis = z.infer<typeof FindingAnalysisSchema>;

export const AnalysisResponseSchema = z.strictObject({
  findings: z.array(FindingAnalysisSchema).max(1),
  noFindingReason: Text(600).nullable(),
});
export type AnalysisResponse = z.infer<typeof AnalysisResponseSchema>;

// Used when no code diff was supplied: the output format itself only permits a null cause.
export const AnalysisResponseNoCauseSchema = z.strictObject({
  findings: z.array(FindingAnalysisSchema.extend({ suggestedCause: z.null() })).max(1),
  noFindingReason: Text(600).nullable(),
});
