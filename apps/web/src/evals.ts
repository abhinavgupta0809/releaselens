// The published evaluation summary (eval/scripts/publish.ts). Absent until someone publishes one.
export type Interval = { mean: number; low: number; high: number };
export type GridRow = {
  build: string; app: string; label: string; role: string | null; description: string;
  cells: { profile: string; expected: boolean; runs: number; flagged: number; correct: number }[];
};
type Totals = {
  cells: number; cellsAlwaysCorrect: number; runs: number; truePositive: number; positives: number; falsePositive: number; negatives: number; unstable: number;
};
type Rule = { passRate: Interval; passAt: Record<string, Interval>; passHat: Record<string, Interval> } | null;
export type ModelResult = {
  model: string; vendor: string; label: string; ran: boolean; infraErrors: number;
  score: {
    tries: { caseId: string; repeat: number; status: string; why: string[]; pass: Record<string, boolean> }[];
    cases: number; incompleteCases: string[];
    rules: { primary: Rule; lenient_impact: Rule; ignore_length: Rule; post_hoc_uncertainty: Rule };
    withheld: number; withheldByUncertaintyRuleOnly: number;
    meanCostUsd: number | null; p50Ms: number | null; over60s: number;
  } | null;
  rescored?: ModelResult['score'];
};
export type EvalSummary = {
  checker?: { measuredWith: string; note: string };
  generatedAt: string; commit: string; labelStatus: string;
  detection: { source: string; profiles: string[]; grid: GridRow[]; totals: Totals; earlier: { grid: GridRow[]; totals: Totals } };
  pixel: {
    source: string; threshold: number;
    builds: { build: string; app: string; label: string; role: string | null; hasProblem: boolean; maxDiff: number; where?: string | null; flagged: Record<string, boolean>; releaselensFlagged: boolean }[];
  };
  models: { source: string; set: string; tries: number; cases: { id: string; app: string; label: string; profile: string }[]; results: ModelResult[] };
  judge: null | {
    model: string; controls: number; controlsFailed: number; humanLabels: number; humanAgreement: number | null; validated: boolean; withheldJudged?: number; withheldSupported?: number; contradictedTotal?: number; contradictedSlipOff?: number;
    byModel: { model: string; answers: number; supported: number; claims: number; contradicted: number; notVerifiable: number }[];
  };
  earlierModels?: { source: string; date: string; cases: number; tries: number; results: { model: string; label: string; passAt: number; passHat: number }[] };
  previousHaiku: { source: string; date: string; cases: number; tries: number; passAt3: number; passHat3: number };
  pilot: null | { sessions: number; changes: string[] };
  /** Decision 0018: releases written by someone who never saw the tool, locked before any run. Absent until run. */
  unseen?: Unseen | null;
};
export type UnseenCell = { profile: string; expected: boolean; second: boolean | null; agreed: boolean; runs: { comparison: string | null; note: string | null; step: string | null; reason: string | null }[]; verdict: 'right' | 'missed' | 'false_alarm' | 'unclear' | 'mixed' };
export type UnseenRow = { id: string; app: string; summary: string; why: string; shot: string | null; cells: UnseenCell[] };
export type Unseen = {
  source: string; lockedCommit: string; releasesSha: string; labelsSha: string; secondSha: string | null; ranAt: string; profiles: string[];
  agreement: { same: number; of: number } | null; repeats: number; rows: UnseenRow[];
  causes?: { verdict: string; ids: string[]; whose: string; what: string; checked: string; checks: number }[];
};

const files = import.meta.glob<EvalSummary>('../../../eval/published/summary.json', { eager: true, import: 'default' });
export const publishedSummary: EvalSummary | null = Object.values(files)[0] ?? null;

/** One count per check, not per repeat. Checks the two labellers disagreed on are left out. */
export function unseenOf(s: EvalSummary | null) {
  if (!s?.unseen) return null;
  const cells = s.unseen.rows.flatMap((r) => r.cells).filter((c) => c.agreed);
  const broken = cells.filter((c) => c.expected);
  const fine = cells.filter((c) => !c.expected);
  const count = (xs: UnseenCell[], ...v: UnseenCell['verdict'][]) => xs.filter((c) => v.includes(c.verdict)).length;
  return {
    broken: broken.length, caught: count(broken, 'right'), missed: count(broken, 'missed'), fine: fine.length, falseAlarms: count(fine, 'false_alarm'),
    unclear: count(cells, 'unclear', 'mixed'), unclearBroken: count(broken, 'unclear', 'mixed'), unclearFine: count(fine, 'unclear', 'mixed'), disputed: s.unseen.rows.flatMap((r) => r.cells).filter((c) => !c.agreed).length,
    releases: s.unseen.rows.length,
    brokenReleases: s.unseen.rows.filter((r) => r.cells.some((c) => c.agreed && c.expected)).length,
    foundReleases: s.unseen.rows.filter((r) => r.cells.some((c) => c.agreed && c.expected && c.verdict === 'right')).length,
    harmlessReleases: s.unseen.rows.filter((r) => r.cells.every((c) => c.agreed && !c.expected)).length,
    quietReleases: s.unseen.rows.filter((r) => r.cells.every((c) => c.agreed && !c.expected && c.verdict === 'right')).length,
  };
}
