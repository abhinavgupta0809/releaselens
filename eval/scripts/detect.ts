// Runs demo builds through the product's own run job (real Chromium, real
// artifacts, no model) and saves every run. Scoring is separate: this module
// never reads ground truth.
//
//   pnpm tsx eval/scripts/detect.ts --builds cand-08,cand-09 --profiles standard,small_screen --repeats 3 --out .eval-data/demo
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { deterministicExplainer } from '@releaselens/analysis';
import { CandidateBuildIdSchema, type DemoFlowId, flowIdOfBuild, FlowSchema, ProfileIdSchema } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { flowHash } from '../../packages/runner/src/index';
import { chromium } from 'playwright';
import { FileRunRepository } from '../../apps/api/src/adapters/file-run-repository';
import { LocalArtifactStore } from '../../apps/api/src/adapters/local-artifact-store';
import { REPO_ROOT } from '../../apps/api/src/config';
import { createFixtureClient } from '../../apps/api/src/fixture-client';
import { createRunJob, type DemoFlows, initialPairs } from '../../apps/api/src/run-job';

const { values } = parseArgs({ options: { builds: { type: 'string' }, profiles: { type: 'string' }, repeats: { type: 'string' }, out: { type: 'string' } } });
if (!values.builds || !values.profiles || !values.out) throw new Error('Usage: --builds a,b --profiles p,q --repeats N --out dir');
const builds = values.builds.split(',').map((b) => CandidateBuildIdSchema.parse(b));
const profiles = values.profiles.split(',').map((p) => ProfileIdSchema.parse(p));
const repeats = Number(values.repeats ?? '1');
const dataDir = resolve(values.out);
mkdirSync(dataDir, { recursive: true });

const json = (path: string) => JSON.parse(readFileSync(resolve(REPO_ROOT, path), 'utf8'));
const demo = (id: DemoFlowId) => {
  const flow = FlowSchema.parse(json(`fixtures/flows/${id}.json`));
  return { flow, values: json(`fixtures/data/${flow.fixtureRef}.json`) as Record<string, string> };
};
const demoFlows = { 'checkout-v1': demo('checkout-v1'), 'booking-v1': demo('booking-v1'), 'signup-v1': demo('signup-v1') } satisfies DemoFlows;

const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-01' });
const origins = {
  baseline: await baseline.listen({ host: '127.0.0.1', port: 0 }),
  candidate: await candidate.listen({ host: '127.0.0.1', port: 0 }),
};
const repo = new FileRunRepository(dataDir);
const job = createRunJob({
  repo, artifacts: new LocalArtifactStore(dataDir), fixtures: createFixtureClient(), explain: deterministicExplainer,
  launchBrowser: () => chromium.launch(), origins, ...demoFlows['checkout-v1'], demoFlows,
});

for (let repeat = 1; repeat <= repeats; repeat += 1) {
  for (const build of builds) {
    const flowId = flowIdOfBuild(build);
    const run = await repo.create({
      request: { candidateBuild: build, flowId, profiles, flowHash: flowHash(demoFlows[flowId].flow) }, pairs: initialPairs(profiles),
    });
    await job(run.id, new AbortController().signal);
    const done = (await repo.get(run.id))!;
    const row = {
      runId: run.id, build, repeat, status: done.status,
      cells: Object.fromEntries(done.pairs.map((p) => {
        const failed = p.candidate?.steps.find((s) => s.status === 'failed');
        return [p.profileId, { comparison: p.comparison, step: failed?.stepId ?? null, reason: failed?.failure?.reason ?? null }];
      })),
    };
    appendFileSync(join(dataDir, 'cells.jsonl'), `${JSON.stringify(row)}\n`);
    console.log(`${build} #${repeat} ${done.status}: ${done.pairs.map((p) => `${p.profileId}=${p.comparison}`).join(' ')}`);
  }
}
await baseline.close();
await candidate.close();
