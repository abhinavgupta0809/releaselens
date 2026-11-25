import { AnalysisResponseSchema, type FindingAnalysis, type ProfileId } from '@releaselens/contracts';
import { lintClaims } from './claim-lint';
import type { EvidenceBundle } from './evidence';

export type ValidationResult = { ok: true; analysis: FindingAnalysis } | { ok: false; errors: string[] };

/**
 * Grounding checks on model output. Schema validity is not enough: every
 * cited ID must exist in the supplied bundle, the output may not contradict
 * the recorded execution outcome, and its free text may not make a claim the
 * product never shows (claim-lint.ts).
 */
export function validateAnalysis(
  raw: unknown,
  ctx: { bundle: EvidenceBundle; stepId: string; profileId: ProfileId },
): ValidationResult {
  const parsed = AnalysisResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => `schema: ${i.path.join('.') || 'output'}: ${i.message}`) };
  }
  const blocked = ctx.bundle.candidateOutcome === 'blocked';
  // Free-text claims the product must never show (EV-02), checked before anything else can return.
  const claimErrors = lintClaims(parsed.data, ctx.bundle);
  const [analysis] = parsed.data.findings;
  if (!analysis) {
    return {
      ok: false,
      errors: [
        blocked ? 'The model returned no finding although the candidate run was recorded as blocked.' : 'The model returned no finding.',
        ...claimErrors,
      ],
    };
  }

  const errors: string[] = [...claimErrors];
  const known = new Set(ctx.bundle.items.map((i) => i.id));
  const cited = [
    ...analysis.observations.flatMap((o) => o.evidenceIds),
    ...analysis.userImpact.evidenceIds,
    ...(analysis.suggestedCause?.codeEvidenceIds ?? []),
  ];
  for (const id of cited) if (!known.has(id)) errors.push(`Cited evidence ID ${id} is not in the supplied bundle.`);
  if (analysis.stepId !== ctx.stepId) errors.push(`stepId ${analysis.stepId} does not match the finding step ${ctx.stepId}.`);
  if (analysis.profileId !== ctx.profileId) errors.push(`profileId ${analysis.profileId} does not match the tested profile ${ctx.profileId}.`);
  if (analysis.suggestedCause !== null) errors.push('suggestedCause must be null: no code evidence was supplied.');
  if (blocked && analysis.userImpact.proposedImpact === 'none') {
    errors.push('proposedImpact "none" contradicts the recorded blocked candidate outcome.');
  }
  return errors.length ? { ok: false, errors } : { ok: true, analysis };
}
