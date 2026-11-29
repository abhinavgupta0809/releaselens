// Multi-model comparison (decision 0012 §6): every contestant answers every
// frozen case `--tries` times through the product explainer. Resumable: a try
// already scored is never called again. Without --yes it prints the plan.
//
//   pnpm tsx eval/scripts/models.ts --set eval/cases/demo-v1 --out eval/results/<name> --tries 5 [--models a,b] [--cases x,y] [--env-file path] [--yes]
//
// This module feeds models. It must never read evaluator ground truth.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { createLiveExplainer, estimateCostUsd, type ModelCallRecord } from '@releaselens/analysis';
import { REPO_ROOT } from '../../apps/api/src/config';
import { type FrozenCase, loadFrozenSet } from './lib/cases';
import { isAuthFailure, runLive } from './lib/calls';
import { CAPS_USD, CONTESTANTS, EFFORT, EVAL_PRICES, EVAL_TIMEOUT_MS, ledgerFor, makeProvider, vendorKey } from './lib/models';
import { requestSchema } from './lib/openai-provider';
import { type InfraRow, isModelOutcome, type TryRow } from './lib/tries';

const { values } = parseArgs({
  options: {
    set: { type: 'string' }, out: { type: 'string' }, tries: { type: 'string' }, models: { type: 'string' }, cases: { type: 'string' },
    'env-file': { type: 'string' }, yes: { type: 'boolean' },
  },
});
if (!values.set || !values.out) throw new Error('Usage: --set eval/cases/<set> --out eval/results/<name> --tries N [--models a,b] [--cases x,y] [--env-file path] [--yes]');
if (values['env-file']) process.loadEnvFile(resolve(values['env-file']));
const tries = Number(values.tries ?? '5');
const outDir = resolve(values.out);
const spendDir = join(REPO_ROOT, 'data/eval-spend');
const cases = loadFrozenSet(resolve(values.set)).filter((c) => !values.cases || values.cases.split(',').includes(c.caseId));
if (cases.length === 0) throw new Error('No matching cases.');
for (const c of cases.filter((x) => x.bundleChanged)) throw new Error(`Case ${c.caseId}: the evidence bundle differs from its frozen hash.`);
const wanted = CONTESTANTS.filter((m) => !values.models || values.models.split(',').includes(m.model));
const runnable = wanted.filter((m) => vendorKey(m.vendor, process.env));
const notRun = wanted.filter((m) => !vendorKey(m.vendor, process.env));

const rowsPath = join(outDir, 'tries.jsonl');
const errorsPath = join(outDir, 'errors.jsonl');
const scored = new Set((existsSync(rowsPath) ? readFileSync(rowsPath, 'utf8').split('\n').filter(Boolean) : []).map((l) => {
  const r = JSON.parse(l) as TryRow;
  return `${r.model}|${r.caseId}|${r.repeat}`;
}));
const todo = runnable.flatMap((m) => cases.flatMap((c) => Array.from({ length: tries }, (_, i) => ({ m, c, repeat: i + 1 }))))
  .filter((t) => !scored.has(`${t.m.model}|${t.c.caseId}|${t.repeat}`));

console.log(`Plan: ${todo.length} calls (${cases.length} cases × ${tries} tries × ${runnable.length} models; ${scored.size} already done).`);
for (const vendor of ['anthropic', 'openai'] as const) console.log(`  ${vendor}: estimated spend so far $${(await ledgerFor(vendor, spendDir).spentUsd()).toFixed(4)} of $${CAPS_USD[vendor]}.`);
for (const m of notRun) console.log(`  ${m.model}: NOT RUN, no ${m.vendor === 'openai' ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY'}.`);
if (!values.yes) {
  console.log('Nothing called: pass --yes.');
  process.exit(0);
}

mkdirSync(join(outDir, 'records'), { recursive: true });
writeFileSync(join(outDir, 'config.json'), `${JSON.stringify({
  set: values.set, tries, effort: EFFORT, timeoutMs: EVAL_TIMEOUT_MS, models: wanted.map((m) => ({ ...m, run: runnable.includes(m) })),
  prices: EVAL_PRICES, openaiSchema: requestSchema(false), startedAt: new Date().toISOString(),
}, null, 2)}\n`);

const redact = (text: string) => [process.env.ANTHROPIC_API_KEY, process.env.OPENAI_API_KEY].reduce<string>((s, k) => (k?.trim() ? s.replaceAll(k.trim(), '[redacted]') : s), text);

async function runModel(m: (typeof CONTESTANTS)[number]): Promise<void> {
  const provider = makeProvider(m, vendorKey(m.vendor, process.env)!, spendDir);
  const oneCall = async (c: FrozenCase) => {
    let record: ModelCallRecord | null = null;
    const [row] = await runLive([c], (save) => createLiveExplainer(provider, save, EVAL_TIMEOUT_MS), 1, (_r, rec) => { record = rec; });
    return { row: row!, record: record as unknown as ModelCallRecord };
  };
  for (const { c, repeat } of todo.filter((t) => t.m === m)) {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const { row, record } = await oneCall(c);
      if (isModelOutcome(record.error)) {
        const full: TryRow = { ...row, repeat, estUsd: row.usage ? estimateCostUsd(m.model, row.usage, EVAL_PRICES) : null, vendor: m.vendor, attempts: attempt, servedByRequestedModel: true };
        writeFileSync(join(outDir, 'records', `${m.model}__${c.caseId}__${repeat}.json`), redact(`${JSON.stringify(record, null, 2)}\n`));
        appendFileSync(rowsPath, redact(`${JSON.stringify(full)}\n`));
        console.log(`${m.model} ${c.caseId} #${repeat}: ${row.status} ${row.proposedCategory ?? ''}/${row.proposedImpact ?? ''} ${row.elapsedMs} ms${row.validationErrors.length ? ` (${row.validationErrors.join('; ').slice(0, 140)})` : ''}`);
        break;
      }
      const infra: InfraRow = { model: m.model, caseId: c.caseId, repeat, attempt, error: redact(record.error!).slice(0, 400), at: new Date().toISOString() };
      appendFileSync(errorsPath, `${JSON.stringify(infra)}\n`);
      console.log(`${m.model} ${c.caseId} #${repeat}: infrastructure error, attempt ${attempt}: ${infra.error.slice(0, 200)}`);
      if (isAuthFailure(record) || /\b(?:400|404)\b|leaves too little|credit balance|insufficient_quota/.test(record.error!)) {
        console.log(`${m.model}: stopped; this error will not go away on retry.`);
        return;
      }
      await sleep(2_000 * 2 ** attempt + Math.random() * 1_000);
    }
  }
}
await Promise.all(runnable.map(runModel));
for (const vendor of ['anthropic', 'openai'] as const) console.log(`${vendor}: estimated spend now $${(await ledgerFor(vendor, spendDir).spentUsd()).toFixed(4)} of $${CAPS_USD[vendor]}.`);
