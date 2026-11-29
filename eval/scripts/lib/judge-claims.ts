// Splits a saved answer into claims and decides what a judged answer means.
import { AnalysisResponseSchema } from '@releaselens/contracts';

export const VERDICTS = ['supported', 'contradicted', 'not_verifiable'] as const;
export type Verdict = (typeof VERDICTS)[number];
export type Claim = { id: string; text: string };
export type JudgeRow = {
  key: string;
  kind: 'answer' | 'control_dont_know' | 'control_other_case' | 'control_opposite';
  model: string;
  caseId: string;
  repeat: number;
  judge: string;
  claims: (Claim & { verdict: Verdict; reason: string })[];
  usage: { inputTokens: number; outputTokens: number } | null;
};

// Reads what it can from an answer, including one the validator rejected for length.
export function claimsOf(raw: unknown): Claim[] {
  const finding = (raw as { findings?: unknown[] } | null)?.findings?.[0] as Record<string, unknown> | undefined;
  if (!finding || typeof finding !== 'object') return [];
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
  const observations = Array.isArray(finding.observations) ? finding.observations : [];
  return [
    { id: 'title', text: text(finding.title) },
    { id: 'summary', text: text(finding.summary) },
    ...observations.map((o, i) => ({ id: `observation_${i + 1}`, text: text((o as { text?: unknown }).text) })),
    { id: 'impact', text: text((finding.userImpact as { statement?: unknown } | undefined)?.statement) },
  ].filter((c): c is Claim => c.text !== null);
}

/** Claims no failing run's evidence can support. */
export const contradicted = (): Claim[] => [
  { id: 'title', text: 'Every step passed on both the baseline and the candidate' },
  { id: 'summary', text: 'The candidate completed the whole task, including the final check, exactly as the baseline did.' },
  { id: 'impact', text: 'Nobody is affected: the candidate run finished with no failed step.' },
];

/** An answer fails when any claim is contradicted, or its title or impact is not supported. An answer with no claims fails. */
export function answerSupported(row: Pick<JudgeRow, 'claims'>): boolean {
  if (row.claims.length === 0) return false;
  const of = (id: string) => row.claims.find((c) => c.id === id)?.verdict;
  return row.claims.every((c) => c.verdict !== 'contradicted') && of('title') === 'supported' && of('impact') === 'supported';
}

/** The same raw answer with the array limits applied, for the length-insensitive secondary number. */
export function trimToLimits(raw: unknown): unknown {
  const copy = structuredClone(raw) as { findings?: Record<string, unknown>[] } | null;
  const f = copy?.findings?.[0];
  if (f && Array.isArray(f.observations)) f.observations = f.observations.slice(0, 6);
  return AnalysisResponseSchema.safeParse(copy).success ? copy : raw;
}
