import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type DemoFlowId, FlowSchema } from '@releaselens/contracts';
import { chromium } from 'playwright';
import { FileRunRepository } from './adapters/file-run-repository';
import { FileSpendLedger } from './adapters/file-spend-ledger';
import { FileTestCaseRepository, loadBuiltinFlows } from './adapters/file-test-case-repository';
import { InProcessDispatcher } from './adapters/in-process-dispatcher';
import { LocalArtifactStore } from './adapters/local-artifact-store';
import { loadConfig, REPO_ROOT } from './config';
import { createDemoReset } from './demo-reset';
import { createExplainerFromEnv } from './explainer';
import { createFixtureClient } from './fixture-client';
import { createValuesLoader } from './fixture-values';
import { createModelCallWriter } from './model-calls';
import { importRecordedRuns } from './recorded-runs';
import { createRunJob, type DemoFlows } from './run-job';
import { buildServer } from './server';

const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(REPO_ROOT, path), 'utf8'));

// Optional local .env (server-side only; never committed).
if (process.env.RL_DISABLE_DOTENV !== '1' && existsSync(resolve(REPO_ROOT, '.env'))) process.loadEnvFile(resolve(REPO_ROOT, '.env'));

const config = loadConfig(process.env);
const flow = FlowSchema.parse(readJson('fixtures/flows/checkout-v1.json'));
const values = readJson('fixtures/data/checkout-standard-v1.json') as Record<string, string>;
const demoFlow = (id: DemoFlowId) => {
  const parsed = FlowSchema.parse(readJson(`fixtures/flows/${id}.json`));
  return { flow: parsed, values: readJson(`fixtures/data/${parsed.fixtureRef}.json`) as Record<string, string> };
};
const demoFlows: DemoFlows = { 'checkout-v1': { flow, values }, 'booking-v1': demoFlow('booking-v1'), 'signup-v1': demoFlow('signup-v1') };

// Recorded runs (fixtures/recorded-runs) are copied in before the adapters index the data directory.
const importedRuns = importRecordedRuns(resolve(REPO_ROOT, 'fixtures/recorded-runs'), config.dataDir);
if (importedRuns.length) console.log(`Imported recorded run(s): ${importedRuns.join(', ')}`);

const repo = new FileRunRepository(config.dataDir);
const artifacts = new LocalArtifactStore(config.dataDir);
const fixtures = createFixtureClient();
const explain = createExplainerFromEnv(process.env, {
  saveModelCall: createModelCallWriter(config.dataDir),
  ledger: new FileSpendLedger(config.dataDir),
});

const aiMode = !process.env.ANTHROPIC_API_KEY?.trim()
  ? 'deterministic evidence summary (ANTHROPIC_API_KEY not set)'
  : !process.env.AI_MODEL?.trim() ? 'unavailable (AI_MODEL not set)'
    : !process.env.AI_BUDGET_USD?.trim() ? 'unavailable (AI_BUDGET_USD not set)'
      : `live (${process.env.AI_MODEL.trim()}, budget $${process.env.AI_BUDGET_USD.trim()}, spent so far $${(await new FileSpendLedger(config.dataDir).spentUsd()).toFixed(4)})`;
console.log(`Explanation mode: ${aiMode}`);

const interrupted = await repo.recoverInterrupted();
if (interrupted.length) console.log(`Marked ${interrupted.length} run(s) interrupted by the previous shutdown: ${interrupted.join(', ')}`);

const loadValues = createValuesLoader(config.fixtureDataDir);
console.log(`Custom targets: localhost${config.allowedTargetHosts.length ? `, ${config.allowedTargetHosts.join(', ')}` : ' only (set RL_ALLOWED_TARGET_HOSTS to allow public hosts)'}`);

const dispatcher = new InProcessDispatcher(createRunJob({
  repo, artifacts, fixtures, explain, launchBrowser: () => chromium.launch(), origins: config.origins, flow, values, demoFlows, loadValues,
}));

const resetDemo = createDemoReset({
  dataDir: config.dataDir, origins: config.origins, fixtures,
  restoreRecorded: () => importRecordedRuns(resolve(REPO_ROOT, 'fixtures/recorded-runs'), config.dataDir),
  forgetRuns: () => repo.forgetRuns(),
});

const testCases = new FileTestCaseRepository(config.dataDir, loadBuiltinFlows(resolve(REPO_ROOT, 'fixtures/flows')));

const app = buildServer({ repo, artifacts, dispatcher, fixtures, config, flow, demoFlows, loadValues, testCases, resetDemo });
await app.listen({ host: config.host, port: config.port });
console.log(`ReleaseLens API listening on http://${config.host}:${config.port} (data: ${config.dataDir})`);
