// Scores multi-model tries (decision 0012 §6). Reads ground truth; never imported by anything that feeds a model.
import { bootstrapMean, type Interval, passAtK, passHatK } from './kpass';
import type { Gold } from './score';
import type { TryRow } from './tries';

export type PassRule = 'primary' | 'lenient_impact' | 'ignore_length';
export type TryScore = { caseId: string; repeat: number; pass: Record<PassRule, boolean>; status: TryRow['status']; why: string[] };
export type ModelScore = {
  model: string;
  tries: TryScore[];
  cases: number;
  incompleteCases: string[];
  rules: Record<PassRule, { passRate: Interval; passAt: Record<number, Interval>; passHat: Record<number, Interval> } | null>;
  meanCostUsd: number | null;
  p50Ms: number | null;
  over60s: number;
};

const KS = [1, 3, 5];
/** Accepted in the lenient-impact secondary number: the runner records these as blocked and the prompt defines no impact terms. */
const LENIENT = new Set(['cand-11', 'cand-17']);

export function scoreTry(row: TryRow, gold: Gold, validIgnoringLength: boolean): TryScore {
  const expected = gold.expected.get(`${row.buildId}:${row.profileId}`);
  if (!expected) throw new Error(`No label for ${row.buildId}:${row.profileId}`);
  const category = row.proposedCategory === expected.category;
  const impact = row.proposedImpact === expected.impact;
  const cited = (row.impactEvidenceCount ?? 0) >= 1;
  const lenient = LENIENT.has(row.buildId) && row.proposedImpact === 'blocked';
  const valid = row.status === 'valid';
  const why = [
    ...(valid ? [] : row.validationErrors.length ? row.validationErrors : [row.errorKind ?? 'no usable answer']),
    ...(row.proposedCategory !== null && !category ? [`category ${row.proposedCategory}, label ${expected.category}`] : []),
    ...(row.proposedImpact !== null && !impact ? [`impact ${row.proposedImpact}, label ${expected.impact}`] : []),
    ...(row.proposedCategory !== null && !cited ? ['user impact cites no evidence'] : []),
  ];
  return {
    caseId: row.caseId, repeat: row.repeat, status: row.status, why,
    pass: {
      primary: valid && category && impact && cited,
      lenient_impact: valid && cited && (impact || lenient) && (category || lenient),
      ignore_length: (valid || validIgnoringLength) && category && impact && cited,
    },
  };
}

export function scoreModel(model: string, rows: TryRow[], gold: Gold, caseIds: string[], n: number, validIgnoringLength: (row: TryRow) => boolean): ModelScore {
  const mine = rows.filter((r) => r.model === model);
  const tries = mine.map((r) => scoreTry(r, gold, r.status === 'valid' || validIgnoringLength(r)));
  const complete = caseIds.filter((id) => tries.filter((t) => t.caseId === id).length === n);
  const perCase = (rule: PassRule) => complete.map((id) => tries.filter((t) => t.caseId === id && t.pass[rule]).length);
  const summarise = (rule: PassRule) => {
    const passes = perCase(rule);
    if (passes.length === 0) return null;
    const at = (f: (n: number, c: number, k: number) => number) => Object.fromEntries(KS.filter((k) => k <= n).map((k) => [k, bootstrapMean(passes.map((c) => f(n, c, k)))]));
    return { passRate: bootstrapMean(passes.map((c) => c / n)), passAt: at(passAtK), passHat: at(passHatK) };
  };
  const costs = mine.map((r) => r.estUsd).filter((c): c is number => c !== null);
  const ms = mine.map((r) => r.elapsedMs).sort((a, b) => a - b);
  return {
    model, tries, cases: complete.length, incompleteCases: caseIds.filter((id) => !complete.includes(id)),
    rules: { primary: summarise('primary'), lenient_impact: summarise('lenient_impact'), ignore_length: summarise('ignore_length') },
    meanCostUsd: costs.length ? costs.reduce((a, b) => a + b, 0) / costs.length : null,
    p50Ms: ms.length ? ms[Math.max(0, Math.ceil(ms.length / 2) - 1)]! : null,
    over60s: ms.filter((x) => x > 60_000).length,
  };
}
