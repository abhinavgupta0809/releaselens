// Builds eval/published/summary.json, the only evaluation file the web app reads (decision 0012 §5).
// Every number is recomputed here from saved results; nothing is typed in by hand.
//
//   pnpm tsx eval/scripts/publish.ts
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type ModelCallRecord, resolveAliases, validateAnalysis } from '@releaselens/analysis';
import { SCENARIOS } from '@releaselens/contracts';
import { REPO_ROOT } from '../../apps/api/src/config';
import { loadFrozenSet, loadRun } from './lib/cases';
import { answerSupported, type JudgeRow, trimToLimits } from './lib/judge-claims';
import { passAtK, passHatK } from './lib/kpass';
import { CONTESTANTS, JUDGE_MODEL } from './lib/models';
import { scoreModel } from './lib/model-score';
import { unseenCells, type UnseenCellRow, type UnseenLabel } from './lib/unseen-score';
import { pairMaxDiff } from './lib/pixel';
import { loadGold } from './lib/score';
import type { InfraRow, TryRow } from './lib/tries';

const at = (p: string) => resolve(REPO_ROOT, p);
const lines = <T>(p: string): T[] => (existsSync(p) ? readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as T) : []);
const json = (p: string) => JSON.parse(readFileSync(at(p), 'utf8'));
type Truth = { build: string; app?: string; role?: string; expectedByProfile: Record<string, string>; description: string; labelStatus: string };
type CellRow = { runId: string; build: string; repeat: number; cells: Record<string, { comparison: string; step: string | null; reason: string | null }> };

const PROFILES = ['standard', 'small_screen', 'zoom300', 'zoom400', 'keyboard', 'pointer_cancel', 'double_press'];
const DETECTION = 'eval/results/2026-12-01-detection-v2';
const MODELS = 'eval/results/2026-12-01-demo-v2';
const SET = 'eval/cases/demo-v2';
const OLD_MODELS = 'eval/results/2026-11-29-demo-v1';
const OLD_SET = 'eval/cases/demo-v1';
const PREVIOUS = 'eval/results/2026-11-24-live-dev-v2-v4';
const TRIES = 5;
const UNSEEN = 'eval/results/2026-12-01-unseen';

// --- the unseen set (decision 0018): null until it has been run
function unseenSummary() {
  if (!existsSync(at(`${UNSEEN}/cells.jsonl`))) return null;
  const read = (p: string) => readFileSync(at(p));
  const hash = (p: string) => createHash('sha256').update(read(p)).digest('hex');
  const labels = json('eval/unseen/labels.json') as UnseenLabel[];
  const second = existsSync(at('eval/unseen/second-labels.json')) ? (json('eval/unseen/second-labels.json') as Pick<UnseenLabel, 'id' | 'labels'>[]) : null;
  const apps = new Map((json('eval/unseen/releases.json') as { id: string; app: string }[]).map((r) => [r.id, r.app]));
  const runs = lines<UnseenCellRow>(at(`${UNSEEN}/cells.jsonl`));
  const rows = labels.map((l) => ({
    id: l.id, app: apps.get(l.id)!, summary: l.summary, why: l.why, shot: existsSync(at(`${UNSEEN}/shots/${l.id}.png`)) ? `${l.id}.png` : null,
    cells: unseenCells(l, second?.find((s) => s.id === l.id) ?? null, runs.filter((r) => r.release === l.id), PROFILES),
  }));
  const pairs = second ? rows.flatMap((r) => r.cells) : [];
  // Reasons were written after scoring; the counts are always recomputed, and every wrong or unclear check must have one.
  const notes = json(`${UNSEEN}/notes.json`) as { causes: { verdict: string; ids: string[]; whose: string; what: string; checked: string }[] };
  const causes = notes.causes.map((c) => ({ ...c, checks: rows.filter((r) => c.ids.includes(r.id)).flatMap((r) => r.cells).filter((x) => x.agreed && x.verdict === c.verdict).length }));
  const explained = causes.reduce((n, c) => n + c.checks, 0);
  const wrong = rows.flatMap((r) => r.cells).filter((c) => c.agreed && c.verdict !== 'right').length;
  if (explained !== wrong) throw new Error(`${wrong} wrong or unclear checks but ${explained} explained`);
  return {
    source: UNSEEN, lockedCommit: (json(`${UNSEEN}/lock.json`) as { commit: string }).commit, releasesSha: hash('eval/unseen/releases.json'), labelsSha: hash('eval/unseen/labels.json'),
    secondSha: second ? hash('eval/unseen/second-labels.json') : null, ranAt: runs[0]!.at, profiles: PROFILES,
    agreement: second ? { same: pairs.filter((c) => c.second === c.expected).length, of: pairs.length } : null, repeats: Math.max(...runs.map((r) => r.repeat)), causes, rows,
  };
}

// --- detection: copy the raw cells out of the scratch run directories once, then score from the copy
const DIRS = ['.eval-data/v5-shop', '.eval-data/v5-clinic', '.eval-data/v5-event'];
mkdirSync(at(DETECTION), { recursive: true });
if (DIRS.every((d) => existsSync(at(`${d}/cells.jsonl`)))) {
  writeFileSync(at(`${DETECTION}/cells.jsonl`), DIRS.map((d) => readFileSync(at(`${d}/cells.jsonl`), 'utf8')).join(''));
  writeFileSync(at(`${DETECTION}/cells-earlier.jsonl`), readFileSync(at('.eval-data/v5-earlier/cells.jsonl'), 'utf8'));
  const pixels = DIRS.flatMap((d) => lines<CellRow>(at(`${d}/cells.jsonl`)).filter((r) => r.repeat === 1).map((r) => {
    const runDir = at(`${d}/runs/${r.runId}`);
    const run = loadRun(runDir);
    const diffs = run.pairs.filter((p) => ['standard', 'small_screen'].includes(p.profileId)).map((p) => ({ profile: p.profileId, ...pairMaxDiff(run, p, runDir) }));
    return { build: r.build, runId: r.runId, diffs };
  }));
  writeFileSync(at(`${DETECTION}/pixels.json`), `${JSON.stringify(pixels, null, 2)}\n`);
}

const truth = json('eval/ground-truth/p1-scenarios.json') as Truth[];
const cells = lines<CellRow>(at(`${DETECTION}/cells.jsonl`));
const releaseLabel = (build: string) => {
  for (const s of SCENARIOS) {
    const b = s.builds.find((x) => x.id === build);
    if (b) return { app: s.name, label: b.label };
  }
  return { app: 'Shop', label: build };
};
const gridFor = (truths: Truth[], rows: CellRow[], profilesOf: (t: Truth) => string[]) => truths.map((t) => {
  const mine = rows.filter((r) => r.build === t.build);
  return {
    build: t.build, ...releaseLabel(t.build), role: t.role ?? null, description: t.description,
    cells: profilesOf(t).map((p) => {
      const seen = mine.map((r) => r.cells[p]?.comparison).filter((x): x is string => x !== undefined && x !== null);
      const expected = t.expectedByProfile[p] === 'observed_regression';
      const flagged = seen.filter((x) => x === 'observed_regression').length;
      return { profile: p, expected, runs: seen.length, flagged, correct: seen.filter((x) => (x === 'observed_regression') === expected && x !== 'inconclusive').length };
    }),
  };
});
const totals = (grid: ReturnType<typeof gridFor>) => {
  const all = grid.flatMap((g) => g.cells).filter((c) => c.runs > 0);
  const sum = (xs: typeof all, f: (c: (typeof all)[number]) => number) => xs.reduce((n, c) => n + f(c), 0);
  return {
    cells: all.length, cellsAlwaysCorrect: all.filter((c) => c.correct === c.runs).length, runs: sum(all, (c) => c.runs),
    truePositive: sum(all.filter((c) => c.expected), (c) => c.flagged), positives: sum(all.filter((c) => c.expected), (c) => c.runs),
    falsePositive: sum(all.filter((c) => !c.expected), (c) => c.flagged), negatives: sum(all.filter((c) => !c.expected), (c) => c.runs),
    unstable: all.filter((c) => c.flagged !== 0 && c.flagged !== c.runs).length,
  };
};
const grid = gridFor(truth, cells, () => PROFILES);
const earlierTruth = json('eval/ground-truth/p0-cases.json') as Truth[];
const earlierRows = lines<CellRow>(at(`${DETECTION}/cells-earlier.jsonl`));
const earlier = gridFor(earlierTruth, earlierRows, (t) => Object.keys(t.expectedByProfile));

// --- pixel baseline
type Pixel = { build: string; diffs: { profile: string; max: number; frames: number; where: string | null }[] };
const pixels = existsSync(at(`${DETECTION}/pixels.json`)) ? (json(`${DETECTION}/pixels.json`) as Pixel[]) : [];
const pixel = pixels.map((p) => {
  const t = truth.find((x) => x.build === p.build)!;
  const max = Math.max(...p.diffs.map((d) => d.max));
  const where = p.diffs.find((d) => d.max === max)?.where ?? null;
  const detected = grid.find((g) => g.build === p.build)!.cells.some((c) => c.flagged === c.runs && c.runs > 0);
  return {
    build: p.build, ...releaseLabel(p.build), role: t.role ?? null, hasProblem: Object.values(t.expectedByProfile).includes('observed_regression'),
    maxDiff: max, where, flagged: { '0': max > 0, '0.001': max > 0.001, '0.01': max > 0.01 }, releaselensFlagged: detected,
  };
});

// --- models
const gold = loadGold(at('eval/ground-truth/p1-scenarios.json'));
const set = new Map(loadFrozenSet(at(SET)).map((c) => [c.caseId, c]));
const caseIds = [...set.keys()];
const rows = lines<TryRow>(at(`${MODELS}/tries.jsonl`));
const infra = lines<InfraRow>(at(`${MODELS}/errors.jsonl`));
const recordOf = (r: TryRow) => JSON.parse(readFileSync(at(`${MODELS}/records/${r.model}__${r.caseId}__${r.repeat}.json`), 'utf8')) as ModelCallRecord;
// Only answers rejected for length are reconsidered here, so fixing another checker rule can't move this number.
const validTrimmed = (r: TryRow) => {
  if (!r.validationErrors.some((e) => /observations: Too big/.test(e))) return false;
  const c = set.get(r.caseId)!;
  const record = recordOf(r);
  return validateAnalysis(resolveAliases(trimToLimits(record.raw), record.evidenceAliases ?? {}), { bundle: c.bundle, stepId: c.finding.stepId, profileId: c.pair.profileId }).ok;
};
// The same saved answers under today's checker (the "e.g." fix came after the scores were measured). No model is called.
const validNow = (r: TryRow) => {
  const c = set.get(r.caseId)!;
  const record = recordOf(r);
  if (record.error !== null) return { ok: false, errors: [record.error] };
  const v = validateAnalysis(resolveAliases(record.raw, record.evidenceAliases ?? {}), { bundle: c.bundle, stepId: c.finding.stepId, profileId: c.pair.profileId });
  return v.ok ? { ok: true, errors: [] as string[] } : { ok: false, errors: v.errors };
};
const rescoredRows = rows.map((r) => {
  const now = validNow(r);
  return { ...r, status: now.ok ? ('valid' as const) : r.status === 'error' ? r.status : ('invalid' as const), validationErrors: now.errors };
});
const models = CONTESTANTS.map((m) => ({
  rescored: rows.some((r) => r.model === m.model) ? scoreModel(m.model, rescoredRows, gold, caseIds, TRIES, () => false) : null,
  ...m, ran: rows.some((r) => r.model === m.model), infraErrors: infra.filter((e) => e.model === m.model).length,
  score: rows.some((r) => r.model === m.model) ? scoreModel(m.model, rows, gold, caseIds, TRIES, validTrimmed) : null,
}));

// --- the 29 Nov batch, kept for reference
const oldCaseIds = loadFrozenSet(at(OLD_SET)).map((c) => c.caseId);
const oldRows = lines<TryRow>(at(`${OLD_MODELS}/tries.jsonl`));

// --- judge
const judged = lines<JudgeRow>(at(`${MODELS}/judge.jsonl`));
const controls = judged.filter((j) => j.kind !== 'answer');
const controlsFailed = controls.filter((j) => !answerSupported(j)).length;
type HumanRow = { key: string; rater: string; supported: boolean };
const human = lines<HumanRow>(at(`${MODELS}/human-labels.jsonl`));
const judgeOf = new Map(judged.filter((j) => j.kind === 'answer').map((j) => [j.key, answerSupported(j)]));
const compared = human.filter((h) => judgeOf.has(h.key));
const agreement = compared.length ? compared.filter((h) => judgeOf.get(h.key) === h.supported).length / compared.length : null;
const judge = judged.length === 0 ? null : {
  model: JUDGE_MODEL, controls: controls.length, controlsFailed, humanLabels: compared.length, humanAgreement: agreement,
  validated: controls.length > 0 && controlsFailed === controls.length && agreement !== null && agreement >= 0.8,
  byModel: CONTESTANTS.map((m) => {
    const mine = judged.filter((j) => j.kind === 'answer' && j.model === m.model);
    const claims = mine.flatMap((j) => j.claims);
    return {
      model: m.model, answers: mine.length, supported: mine.filter(answerSupported).length, claims: claims.length,
      contradicted: claims.filter((c) => c.verdict === 'contradicted').length, notVerifiable: claims.filter((c) => c.verdict === 'not_verifiable').length,
    };
  }),
};

// Of the answers the checker withheld, how many does the judge call supported? (An estimate of over-strictness; only as good as the judge.)
const withheldKeys = new Set(rows.filter((r) => r.status === 'invalid').map((r) => `answer|${r.model}|${r.caseId}|${r.repeat}`));
const withheldJudged = judged.filter((j) => j.kind === 'answer' && withheldKeys.has(j.key));
const contradictedProfiles = judged.filter((j) => j.kind === 'answer').flatMap((j) => j.claims.filter((c) => c.verdict === 'contradicted').map(() => set.get(j.caseId)!.pair.profileId));
if (judge) Object.assign(judge, { contradictedTotal: contradictedProfiles.length, contradictedSlipOff: contradictedProfiles.filter((p) => p === 'pointer_cancel').length, withheldJudged: withheldJudged.length, withheldSupported: withheldJudged.filter(answerSupported).length });

// --- the earlier Haiku batch, rescored with pass@3 / pass^3
const prevGold = loadGold(at('eval/ground-truth/p0-cases.json'));
const prevRows = lines<TryRow>(at(`${PREVIOUS}/calls.jsonl`));
const prevCases = [...new Set(prevRows.map((r) => r.caseId))];
const prev = prevCases.map((id) => {
  const mine = prevRows.filter((r) => r.caseId === id);
  const good = mine.filter((r) => {
    const e = prevGold.expected.get(`${r.buildId}:${r.profileId}`);
    return r.status === 'valid' && e && r.proposedCategory === e.category && r.proposedImpact === e.impact;
  }).length;
  return { caseId: id, n: mine.length, pass: good };
});

const summary = {
  generatedAt: new Date().toISOString(),
  commit: execSync('git rev-parse --short HEAD', { cwd: REPO_ROOT }).toString().trim(),
  labelStatus: gold.labelStatus,
  detection: { source: DETECTION, profiles: PROFILES, grid, totals: totals(grid), earlier: { grid: earlier, totals: totals(earlier) } },
  pixel: { source: `${DETECTION}/pixels.json`, threshold: 0.001, builds: pixel },
  models: {
    source: MODELS, set: SET, tries: TRIES,
    cases: caseIds.map((id) => ({ id, ...releaseLabel(set.get(id)!.run.request.target === 'custom' ? '' : (set.get(id)!.run.request as { candidateBuild: string }).candidateBuild), profile: set.get(id)!.pair.profileId })),
    results: models,
  },
  judge,
  previousHaiku: {
    source: PREVIOUS, date: '2026-11-24', cases: prev.length, tries: 3,
    passAt3: prev.filter((c) => passAtK(c.n, c.pass, 3) === 1).length, passHat3: prev.filter((c) => passHatK(c.n, c.pass, 3) === 1).length,
  },
  // The batch on the apps' earlier look, as measured that day (its checker had the "e.g." bug). Different cases, so not a trend.
  earlierModels: {
    source: OLD_MODELS, date: '2026-11-29', cases: oldCaseIds.length, tries: TRIES,
    results: CONTESTANTS.filter((m) => oldRows.some((r) => r.model === m.model)).map((m) => {
      const p = scoreModel(m.model, oldRows, gold, oldCaseIds, TRIES, () => false).rules.primary!;
      return { model: m.model, label: m.label, passAt: p.passAt[TRIES]!.mean, passHat: p.passHat[TRIES]!.mean };
    }),
  },
  pilot: null,
  unseen: unseenSummary(),
};
mkdirSync(at('eval/published'), { recursive: true });
writeFileSync(join(at('eval/published'), 'summary.json'), `${JSON.stringify(summary, null, 1)}\n`);

// --- the eval set itself, for the app's "Eval set" page: every label, every answer, and why it passed or failed
const sha = (p: string) => createHash('sha256').update(readFileSync(at(p))).digest('hex');
const expectedOf = (caseId: string, profile: string) => gold.expected.get(`${caseId.slice(0, 7)}:${profile}`)!;
const evalSet = {
  files: [
    { what: 'The right answers for our own releases', path: 'eval/ground-truth/p1-scenarios.json' },
    { what: 'What the browser reported, every run', path: `${DETECTION}/cells.jsonl` },
    { what: 'Every AI answer and its score', path: `${MODELS}/tries.jsonl` },
    { what: 'Every judge verdict', path: `${MODELS}/judge.jsonl` },
    ...(existsSync(at('eval/unseen/labels.json')) ? [
      { what: 'Unseen releases', path: 'eval/unseen/releases.json' }, { what: 'Unseen answers, first labeller', path: 'eval/unseen/labels.json' },
      ...(existsSync(at('eval/unseen/second-labels.json')) ? [{ what: 'Unseen answers, second labeller', path: 'eval/unseen/second-labels.json' }] : []),
      ...(existsSync(at(`${UNSEEN}/cells.jsonl`)) ? [{ what: 'Unseen runs, every check', path: `${UNSEEN}/cells.jsonl` }] : []),
    ] : []),
  ].map((f) => ({ ...f, sha256: sha(f.path) })),
  labelStatus: gold.labelStatus,
  cases: caseIds.map((id) => {
    const c = set.get(id)!;
    const build = (c.run.request as { candidateBuild: string }).candidateBuild;
    const shots = JSON.parse(readFileSync(at(`${SET}/${id}/case.json`), 'utf8')).imageSha256 as Record<string, string>;
    return {
      id, build, ...releaseLabel(build), profile: c.pair.profileId, step: c.finding.stepId, what: truth.find((t) => t.build === build)!.description, expected: expectedOf(id, c.pair.profileId),
      shots: Object.keys(shots).map((a) => { const ref = c.run.artifacts.find((x) => x.id === a)!; return { id: a, side: ref.side, stage: ref.stage, step: ref.stepId }; }),
      answers: rows.filter((r) => r.caseId === id).map((r) => {
        const raw = (recordOf(r).raw as { findings?: Record<string, unknown>[] } | null)?.findings?.[0] ?? {};
        const j = judged.find((x) => x.key === `answer|${r.model}|${id}|${r.repeat}`);
        const s = models.find((m) => m.model === r.model)!.score!.tries.find((t) => t.caseId === id && t.repeat === r.repeat)!;
        return {
          model: r.model, label: CONTESTANTS.find((m) => m.model === r.model)!.label, repeat: r.repeat, pass: s.pass.primary, shown: s.status === 'valid', why: s.why,
          title: raw.title ?? null, summary: raw.summary ?? null, category: raw.proposedCategory ?? null, impact: (raw.userImpact as { level?: string } | undefined)?.level ?? r.proposedImpact ?? null,
          judge: j ? { supported: answerSupported(j), problems: j.claims.filter((x) => x.verdict !== 'supported').map((x) => ({ text: x.text, verdict: x.verdict, reason: x.reason })) } : null,
        };
      }),
    };
  }),
};
writeFileSync(join(at('eval/published'), 'eval-set.json'), `${JSON.stringify(evalSet)}\n`);

const pct = (x: number) => `${Math.round(x * 100)}%`;
const t = summary.detection.totals;
const out = [
  `# Evaluation summary (generated ${summary.generatedAt}, commit ${summary.commit})`, '',
  'Scored with the checker as it is now (after the "e.g." fix). The "rescored" column applies today\'s checker to the saved answers.', '',
  `Labels: ${summary.labelStatus}. Development set on apps we built; not a held-out result.`, '',
  `Detection: ${t.cellsAlwaysCorrect}/${t.cells} build×condition cells correct in every repeat; found ${t.truePositive}/${t.positives}, false alarms ${t.falsePositive}/${t.negatives}, unstable cells ${t.unstable}.`,
  `Earlier builds (p0 key): ${summary.detection.earlier.totals.cellsAlwaysCorrect}/${summary.detection.earlier.totals.cells}.`, '',
  `Pixel comparison (>0.1%): flagged ${pixel.filter((p) => p.hasProblem && p.flagged['0.001']).length}/${pixel.filter((p) => p.hasProblem).length} broken and ${pixel.filter((p) => !p.hasProblem && p.flagged['0.001']).length}/${pixel.filter((p) => !p.hasProblem).length} harmless builds.`, '',
  '| Model | Cases | pass rate | pass@5 | pass^5 | pass^5 (lenient impact) | pass^5 (ignore length) | pass^5 (POST HOC: uncertainty rule off) | withheld | of those, uncertainty rule only | RESCORED with fixed checker: pass^5 / withheld | $/call | p50 ms | infra errors |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ...models.map((m) => (m.score?.rules.primary
    ? `| ${m.model} | ${m.score.cases} | ${pct(m.score.rules.primary.passRate.mean)} | ${pct(m.score.rules.primary.passAt[5]!.mean)} | ${pct(m.score.rules.primary.passHat[5]!.mean)} (${pct(m.score.rules.primary.passHat[5]!.low)}–${pct(m.score.rules.primary.passHat[5]!.high)}) | ${pct(m.score.rules.lenient_impact!.passHat[5]!.mean)} | ${pct(m.score.rules.ignore_length!.passHat[5]!.mean)} | ${pct(m.score.rules.post_hoc_uncertainty!.passHat[5]!.mean)} | ${m.score.withheld} | ${m.score.withheldByUncertaintyRuleOnly} | ${pct(m.rescored!.rules.primary!.passHat[5]!.mean)} / ${m.rescored!.withheld} | ${m.score.meanCostUsd?.toFixed(5)} | ${m.score.p50Ms} | ${m.infraErrors} |`
    : `| ${m.model} | not run | | | | | | | | | | | | |`)), '',
  judge ? `Judge (${judge.model}): controls failed ${judge.controlsFailed}/${judge.controls}; human agreement ${judge.humanAgreement === null ? 'none yet' : pct(judge.humanAgreement)}; ${judge.validated ? 'validated' : 'NOT VALIDATED'}. ${judge.byModel.filter((m) => m.answers).map((m) => `${m.model}: ${m.supported}/${m.answers} answers supported, ${m.contradicted}/${m.claims} claims contradicted`).join('; ')}.` : 'Judge: not run.',
  `Haiku 24 Nov batch: pass@3 ${summary.previousHaiku.passAt3}/${summary.previousHaiku.cases}, pass^3 ${summary.previousHaiku.passHat3}/${summary.previousHaiku.cases}.`,
].join('\n');
if (existsSync(at(MODELS)) && !existsSync(at(`${DETECTION}/summary.md`))) writeFileSync(at(`${DETECTION}/summary.md`), `${out}\n`);
console.log(out);
