import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FlowSchema } from '@releaselens/contracts';
import { chromium } from 'playwright';
import { FileRunRepository } from './adapters/file-run-repository';
import { InProcessDispatcher } from './adapters/in-process-dispatcher';
import { LocalArtifactStore } from './adapters/local-artifact-store';
import { loadConfig, REPO_ROOT } from './config';
import { deterministicExplainer } from './explainer';
import { createFixtureClient } from './fixture-client';
import { createRunJob } from './run-job';
import { buildServer } from './server';

const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(REPO_ROOT, path), 'utf8'));

const config = loadConfig(process.env);
const flow = FlowSchema.parse(readJson('fixtures/flows/checkout-v1.json'));
const values = readJson('fixtures/data/checkout-standard-v1.json') as Record<string, string>;

const repo = new FileRunRepository(config.dataDir);
const artifacts = new LocalArtifactStore(config.dataDir);
const fixtures = createFixtureClient();
const explain = deterministicExplainer;

const interrupted = await repo.recoverInterrupted();
if (interrupted.length) console.log(`Marked ${interrupted.length} run(s) interrupted by the previous shutdown: ${interrupted.join(', ')}`);

const dispatcher = new InProcessDispatcher(createRunJob({
  repo, artifacts, fixtures, explain, launchBrowser: () => chromium.launch(), origins: config.origins, flow, values,
}));

const app = buildServer({ repo, artifacts, dispatcher, fixtures, config, flow });
await app.listen({ host: config.host, port: config.port });
console.log(`ReleaseLens API listening on http://${config.host}:${config.port} (data: ${config.dataDir})`);
