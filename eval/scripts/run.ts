// Runs and scores the explainer evaluation (EVALUATION_PLAN §9.3, EV-01).
//
//   pnpm eval:run --mode replay [--runs data/runs]
//       Re-scores saved real model output with the current validator. No model calls.
//   pnpm eval:run --mode replay --results eval/results/<live run> --set eval/cases/<set>
//       Re-scores an earlier live eval run's saved records the same way.
//   pnpm eval:run --mode live --set eval/cases/<set> [--repeats 3] [--yes]
//       Live calls through the product explainer and spend guard. Without --yes it
//       prints the plan and stops. Live batches need Abhinav's approval (decision 0008).
//
// Writes eval/results/<timestamp>-<mode>/{calls.jsonl, summary.md[, records/]}.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { createExplainerFromEnv, estimateCostUsd } from '@releaselens/analysis';
import { FileSpendLedger } from '../../apps/api/src/adapters/file-spend-ledger';
import { loadConfig, REPO_ROOT } from '../../apps/api/src/config';
import { loadFrozenSet } from './lib/cases';
import { type CallRow, isAuthFailure, replayResults, replaySaved, runLive } from './lib/calls';
import { loadGold, renderSummary, score } from './lib/score';

const ALLOWED_MODEL = 'claude-haiku-5-5'; // decision 0003: Haiku only for live calls
const WORST_CASE = { inputTokens: 100_000, outputTokens: 16_000 }; // matches the spend guard's reservation

const { values } = parseArgs({
  options: {
    mode: { type: 'string' }, runs: { type: 'string' }, set: { type: 'string' }, results: { type: 'string' },
    repeats: { type: 'string' }, yes: { type: 'boolean' }, out: { type: 'string' },
  },
});
const mode = values.mode;
if (mode !== 'replay' && mode !== 'live') {
  console.error('Usage: pnpm eval:run --mode replay [--runs data/runs] | --mode live --set eval/cases/<set> [--repeats N] [--yes]');
  process.exit(2);
}

const createdAt = new Date().toISOString();
const outDir = resolve(values.out ?? join(REPO_ROOT, 'eval/results', `${createdAt.replace(/[:.]/g, '-')}-${mode}`));
const rel = (p: string) => relative(REPO_ROOT, p) || '.';

let rows: CallRow[];
let source: string;
if (mode === 'replay' && values.results) {
  if (!values.set) throw new Error('--results needs --set eval/cases/<set> (the set the run used)');
  source = `${rel(resolve(values.results))} on ${rel(resolve(values.set))}`;
  rows = replayResults(resolve(values.results), resolve(values.set));
} else if (mode === 'replay') {
  const runsDir = resolve(values.runs ?? join(REPO_ROOT, 'data/runs'));
  if (!existsSync(runsDir)) throw new Error(`No runs directory at ${runsDir}`);
  source = rel(runsDir);
  rows = replaySaved(runsDir);
} else {
  if (!values.set) throw new Error('--mode live needs --set eval/cases/<set>');
  const dotenv = join(REPO_ROOT, '.env');
  if (process.env.RL_DISABLE_DOTENV !== '1' && existsSync(dotenv)) process.loadEnvFile(dotenv);
  const env = { ...process.env };
  if (!env.ANTHROPIC_API_KEY?.trim() || !env.AI_BUDGET_USD?.trim()) {
    console.error('Live mode needs ANTHROPIC_API_KEY, AI_MODEL and AI_BUDGET_USD; nothing was called.');
    process.exit(2);
  }
  if (env.AI_MODEL !== ALLOWED_MODEL) {
    console.error(`Live evaluation uses ${ALLOWED_MODEL} only (decision 0003); AI_MODEL is ${env.AI_MODEL ?? 'unset'}. Nothing was called.`);
    process.exit(2);
  }
  const setDir = resolve(values.set);
  const cases = loadFrozenSet(setDir);
  const repeats = Number(values.repeats ?? '1');
  if (!Number.isInteger(repeats) || repeats < 1) throw new Error('--repeats must be a positive integer');
  const ledger = new FileSpendLedger(loadConfig(env).dataDir);
  const reserve = estimateCostUsd(ALLOWED_MODEL, WORST_CASE)!;
  console.log(`Plan: ${cases.length} cases × ${repeats} repeats = ${cases.length * repeats} calls on ${ALLOWED_MODEL}.`);
  console.log(`Worst-case reservation $${(reserve * cases.length * repeats).toFixed(3)}; estimated spend so far $${(await ledger.spentUsd()).toFixed(4)} of $${env.AI_BUDGET_USD}.`);
  for (const c of cases.filter((x) => x.bundleChanged)) console.log(`Note: ${c.caseId} bundle differs from its frozen hash (bundle builder changed).`);
  if (!values.yes) {
    console.log('Not run: pass --yes to make these calls.');
    process.exit(0);
  }
  source = rel(setDir);
  mkdirSync(join(outDir, 'records'), { recursive: true });
  rows = await runLive(cases, (save) => createExplainerFromEnv(env, { saveModelCall: save, ledger }), repeats, (row, record) => {
    writeFileSync(join(outDir, 'records', `${row.caseId}-r${row.repeat}.json`), `${JSON.stringify(record, null, 2)}\n`);
    console.log(`${row.caseId} #${row.repeat}: ${row.status}${row.validationErrors.length ? ` (${row.validationErrors.join('; ')})` : ''}`);
    if (isAuthFailure(record)) console.log(`Stopped: the API refused the key (${record.error?.slice(0, 120)}). Fix ANTHROPIC_API_KEY; the remaining calls were not made.`);
  }, isAuthFailure);
  console.log(`Estimated spend now $${(await ledger.spentUsd()).toFixed(4)} of $${env.AI_BUDGET_USD}.`);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'calls.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
const summary = renderSummary(score(rows, loadGold(join(REPO_ROOT, 'eval/ground-truth/p0-cases.json'))), { mode, source, createdAt });
writeFileSync(join(outDir, 'summary.md'), summary);
console.log(`\n${summary}\nWrote ${rel(outDir)}/calls.jsonl and summary.md.`);
