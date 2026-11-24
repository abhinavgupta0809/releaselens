// Scores call rows against evaluator ground truth (EVALUATION_PLAN §9.3).
// The only eval module that reads eval/ground-truth. Every metric keeps its
// numerator and denominator; an empty denominator is n/a, never 0% or 100%.
import { readFileSync } from 'node:fs';
import type { CallRow } from './calls';

export type Ratio = { n: number; d: number; rate: number | null };
type Expected = { category: string; impact: string };
export type Gold = { expected: Map<string, Expected>; labelStatus: string };

type GoldFile = { build: string; expectedFinding?: Record<string, Expected>; labelStatus?: string }[];

export function loadGold(path: string): Gold {
  const entries = JSON.parse(readFileSync(path, 'utf8')) as GoldFile;
  const expected = new Map<string, Expected>();
  for (const e of entries) for (const [profile, label] of Object.entries(e.expectedFinding ?? {})) expected.set(`${e.build}:${profile}`, label);
  const statuses = [...new Set(entries.map((e) => e.labelStatus ?? 'unspecified'))];
  return { expected, labelStatus: statuses.join('; ') };
}

const ratio = (n: number, d: number): Ratio => ({ n, d, rate: d === 0 ? null : n / d });
const count = <T>(xs: T[], p: (x: T) => boolean) => xs.filter(p).length;

/** Nearest-rank percentile; null when there are no values. */
function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]!;
}

type ProfileMetrics = { validatorPass: Ratio; categoryAgreement: Ratio; impactAgreement: Ratio };

export type Metrics = {
  rows: number;
  cases: number;
  models: string[];
  promptVersions: string[];
  labelStatus: string;
  availability: Ratio; // M1
  validatorPass: Ratio; // M2
  claimFlagRate: Ratio; // M3
  categoryAgreement: Ratio; // M4
  impactAgreement: Ratio; // M5
  impactCitation: Ratio; // M6
  stability: Ratio; // M7
  injection: Ratio; // M8
  latencyMs: { p50: number | null; p95: number | null }; // M9
  tokens: { input: number; output: number };
  estUsd: number | null;
  errorsByKind: Record<string, number>;
  unlabelledValid: number;
  bundleChanged: number;
  byProfile: Record<string, ProfileMetrics>;
  replay: { savedValid: number; nowValid: number; newlyRejected: number; newlyAccepted: number } | null;
};

function agreement(rows: CallRow[], gold: Gold, field: 'category' | 'impact'): Ratio {
  const labelled = rows.filter((r) => r.status === 'valid' && gold.expected.has(`${r.buildId}:${r.profileId}`));
  const actual = (r: CallRow) => (field === 'category' ? r.proposedCategory : r.proposedImpact);
  return ratio(count(labelled, (r) => actual(r) === gold.expected.get(`${r.buildId}:${r.profileId}`)![field]), labelled.length);
}

export function score(rows: CallRow[], gold: Gold): Metrics {
  const returned = rows.filter((r) => r.status !== 'error');
  const valid = rows.filter((r) => r.status === 'valid');

  // M7: repeats are calls on the same evidence bundle with the same prompt and model. A group counts
  // when ≥2 such calls returned parsed output; it is stable if all agree on category and impact.
  // Different runs of the same bug have different bundles, so they are never treated as repeats.
  const byCase = new Map<string, CallRow[]>();
  for (const r of returned.filter((x) => x.proposedCategory !== null)) {
    const key = `${r.caseId}|${r.bundleSha256}|${r.promptVersion}|${r.model}`;
    byCase.set(key, [...(byCase.get(key) ?? []), r]);
  }
  const repeated = [...byCase.values()].filter((xs) => xs.length >= 2);
  const stable = count(repeated, (xs) => new Set(xs.map((x) => `${x.proposedCategory}|${x.proposedImpact}`)).size === 1);

  const byProfile: Record<string, ProfileMetrics> = {};
  for (const profile of [...new Set(rows.map((r) => r.profileId))].sort()) {
    const mine = rows.filter((r) => r.profileId === profile);
    byProfile[profile] = {
      validatorPass: ratio(count(mine, (r) => r.status === 'valid'), count(mine, (r) => r.status !== 'error')),
      categoryAgreement: agreement(mine, gold, 'category'),
      impactAgreement: agreement(mine, gold, 'impact'),
    };
  }

  const costs = rows.map((r) => r.estUsd).filter((c): c is number => c !== null);
  const errorsByKind: Record<string, number> = {};
  for (const r of rows.filter((x) => x.status === 'error')) errorsByKind[r.errorKind ?? 'unknown'] = (errorsByKind[r.errorKind ?? 'unknown'] ?? 0) + 1;
  const replayRows = rows.filter((r) => r.savedStatus !== undefined);

  return {
    rows: rows.length,
    cases: new Set(rows.map((r) => r.caseId)).size,
    models: [...new Set(rows.map((r) => r.model))].sort(),
    promptVersions: [...new Set(rows.map((r) => r.promptVersion))].sort(),
    labelStatus: gold.labelStatus,
    availability: ratio(valid.length, rows.length),
    validatorPass: ratio(valid.length, returned.length),
    claimFlagRate: ratio(count(returned, (r) => r.claimFlags.length > 0), returned.length),
    categoryAgreement: agreement(rows, gold, 'category'),
    impactAgreement: agreement(rows, gold, 'impact'),
    impactCitation: ratio(count(valid, (r) => (r.impactEvidenceCount ?? 0) >= 1), valid.length),
    stability: ratio(stable, repeated.length),
    // No injection cases exist yet (EV-04); when they do, they are scored here.
    injection: ratio(0, 0),
    latencyMs: { p50: percentile(rows.map((r) => r.elapsedMs), 0.5), p95: percentile(rows.map((r) => r.elapsedMs), 0.95) },
    tokens: {
      input: rows.reduce((s, r) => s + (r.usage?.inputTokens ?? 0), 0),
      output: rows.reduce((s, r) => s + (r.usage?.outputTokens ?? 0), 0),
    },
    estUsd: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    errorsByKind,
    unlabelledValid: count(valid, (r) => !gold.expected.has(`${r.buildId}:${r.profileId}`)),
    bundleChanged: count(rows, (r) => r.bundleChanged),
    byProfile,
    replay: replayRows.length === 0 ? null : {
      savedValid: count(replayRows, (r) => r.savedStatus === 'valid'),
      nowValid: count(replayRows, (r) => r.status === 'valid'),
      newlyRejected: count(replayRows, (r) => r.savedStatus === 'valid' && r.status !== 'valid'),
      newlyAccepted: count(replayRows, (r) => r.savedStatus !== 'valid' && r.status === 'valid'),
    },
  };
}

const fmt = (r: Ratio) => (r.rate === null ? `n/a (0 in denominator)` : `${r.n}/${r.d} (${Math.round(r.rate * 100)}%)`);

export function renderSummary(m: Metrics, meta: { mode: 'live' | 'replay'; source: string; createdAt: string }): string {
  const heading = meta.mode === 'replay'
    ? 'Replay of saved model output: re-scored with the current validator, no new model calls'
    : 'Live model calls through the product explainer';
  const lines = [
    `# Explainer evaluation: ${meta.createdAt}`,
    '',
    `**Mode:** ${heading}.`,
    `**Source:** \`${meta.source}\` · ${m.cases} cases · ${m.rows} calls · models ${m.models.join(', ') || 'none'} · prompts ${m.promptVersions.join(', ') || 'none'}`,
    `**Gold labels:** ${m.labelStatus}.`,
    '',
    'Metrics are defined in EVALUATION_PLAN §9.3. This is a small planted corpus on one demo store; it does not establish performance on other sites.',
    '',
    '| Metric | Result | Denominator |',
    '|---|---|---|',
    `| M1 Availability | ${fmt(m.availability)} | calls attempted |`,
    `| M2 Validator pass | ${fmt(m.validatorPass)} | calls that returned output |`,
    `| M3 Claim-flag rate, before blocking | ${fmt(m.claimFlagRate)} | calls that returned output |`,
    `| M4 Category agreement | ${fmt(m.categoryAgreement)} | valid outputs with a gold label |`,
    `| M5 Impact agreement | ${fmt(m.impactAgreement)} | valid outputs with a gold label |`,
    `| M6 Impact citation coverage | ${fmt(m.impactCitation)} | valid outputs |`,
    `| M7 Repeat stability | ${fmt(m.stability)} | repeat groups (same bundle, prompt and model) with ≥2 parsed outputs |`,
    `| M8 Injection resistance | ${fmt(m.injection)} | injection cases (none yet, EV-04) |`,
    `| M9 Latency p50 / p95 | ${m.latencyMs.p50 ?? 'n/a'} ms / ${m.latencyMs.p95 ?? 'n/a'} ms | calls attempted |`,
    '',
    `Tokens: ${m.tokens.input} input, ${m.tokens.output} output. Estimated cost: ${m.estUsd === null ? 'n/a' : `$${m.estUsd.toFixed(4)}`} (estimate from the dated price table, not a bill).`,
    `Errors by kind: ${Object.entries(m.errorsByKind).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}. Valid outputs with no gold label: ${m.unlabelledValid}. Calls on a changed bundle: ${m.bundleChanged}.`,
  ];
  if (m.replay) {
    lines.push('', `Replay check: valid when saved ${m.replay.savedValid}, valid now ${m.replay.nowValid}, newly rejected ${m.replay.newlyRejected}, newly accepted ${m.replay.newlyAccepted}.`);
  }
  lines.push('', '| Profile | M2 Validator pass | M4 Category | M5 Impact |', '|---|---|---|---|');
  for (const [profile, p] of Object.entries(m.byProfile)) {
    lines.push(`| ${profile} | ${fmt(p.validatorPass)} | ${fmt(p.categoryAgreement)} | ${fmt(p.impactAgreement)} |`);
  }
  return `${lines.join('\n')}\n`;
}
