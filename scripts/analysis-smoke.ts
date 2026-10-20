// One live analysis call against a saved real run, to verify the provider
// integration end to end. Requires ANTHROPIC_API_KEY and AI_MODEL.
// Usage: pnpm analysis:smoke <runId>
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildEvidenceBundle, createExplainerFromEnv } from '@releaselens/analysis';
import { FileRunRepository } from '../apps/api/src/adapters/file-run-repository';
import { FileSpendLedger } from '../apps/api/src/adapters/file-spend-ledger';
import { LocalArtifactStore } from '../apps/api/src/adapters/local-artifact-store';
import { loadConfig, REPO_ROOT } from '../apps/api/src/config';
import { createModelCallWriter } from '../apps/api/src/model-calls';

if (existsSync(resolve(REPO_ROOT, '.env'))) process.loadEnvFile(resolve(REPO_ROOT, '.env'));
const runId = process.argv[2];
if (!runId) throw new Error('Usage: pnpm analysis:smoke <runId>');
if (!process.env.ANTHROPIC_API_KEY || !process.env.AI_MODEL) {
  console.error('ANTHROPIC_API_KEY and AI_MODEL must both be set; live analysis was not attempted.');
  process.exit(2);
}

const config = loadConfig(process.env);
const repo = new FileRunRepository(config.dataDir);
const artifacts = new LocalArtifactStore(config.dataDir);
const run = await repo.get(runId);
const finding = run?.findings[0];
if (!run || !finding) throw new Error(`Run ${runId} not found or has no finding`);
const pair = run.pairs.find((p) => p.profileId === finding.profileId)!;
const bundle = buildEvidenceBundle(run, pair, finding.stepId, 'Buy one item using the prepared test account');

const explain = createExplainerFromEnv(process.env, {
  saveModelCall: createModelCallWriter(config.dataDir),
  ledger: new FileSpendLedger(config.dataDir),
});
const started = Date.now();
const explanation = await explain({
  run, pair, finding, bundle,
  readImage: async (id) => (await artifacts.get(id))!.bytes,
});
console.log(JSON.stringify({ elapsedMs: Date.now() - started, provenance: explanation.provenance, status: explanation.status, model: explanation.model, unavailableReason: explanation.unavailableReason, validationErrors: explanation.validationErrors, summary: explanation.summary }, null, 2));
console.log(`Estimated total spend so far: $${(await new FileSpendLedger(config.dataDir).spentUsd()).toFixed(4)} of $${process.env.AI_BUDGET_USD}`);
console.log(`Model call record: data/runs/${runId}/model-calls/${finding.id}.json`);
