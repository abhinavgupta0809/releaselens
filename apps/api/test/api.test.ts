import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FlowSchema, type RunView } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import type { FastifyInstance } from 'fastify';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { FileRunRepository } from '../src/adapters/file-run-repository';
import { InProcessDispatcher } from '../src/adapters/in-process-dispatcher';
import { LocalArtifactStore } from '../src/adapters/local-artifact-store';
import { loadConfig } from '../src/config';
import { deterministicExplainer } from '../src/explainer';
import { createFixtureClient } from '../src/fixture-client';
import { createRunJob } from '../src/run-job';
import { buildServer } from '../src/server';

const root = resolve(import.meta.dirname, '../../..');
const flow = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const values = JSON.parse(readFileSync(resolve(root, 'fixtures/data/checkout-standard-v1.json'), 'utf8'));
const runsUrl = '/api/v1/projects/demo/runs';
const TERMINAL = ['completed', 'partial', 'failed', 'cancelled'];

const baselineStore = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidateStore = buildStoreServer({ role: 'candidate', initialBuild: 'cand-01' });
let origins: { baseline: string; candidate: string };

beforeAll(async () => {
  origins = {
    baseline: await baselineStore.listen({ host: '127.0.0.1', port: 0 }),
    candidate: await candidateStore.listen({ host: '127.0.0.1', port: 0 }),
  };
});
afterAll(async () => {
  await baselineStore.close();
  await candidateStore.close();
});

async function unusedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));
  return port;
}

function makeApp(dataDir = mkdtempSync(join(tmpdir(), 'rl-api-')), candidateOrigin?: string): { app: FastifyInstance; dataDir: string } {
  const config = { ...loadConfig({}), dataDir, origins: { baseline: origins.baseline, candidate: candidateOrigin ?? origins.candidate } };
  const repo = new FileRunRepository(dataDir);
  const artifacts = new LocalArtifactStore(dataDir);
  const fixtures = createFixtureClient();
  const dispatcher = new InProcessDispatcher(createRunJob({
    repo, artifacts, fixtures, explain: deterministicExplainer, launchBrowser: () => chromium.launch(),
    origins: config.origins, flow, values, timeouts: { actionMs: 2_000, navigationMs: 5_000 },
  }));
  return { app: buildServer({ repo, artifacts, dispatcher, fixtures, config, flow }), dataDir };
}

const post = (app: FastifyInstance, url: string, payload: unknown) => app.inject({ method: 'POST', url, payload: payload as object });
const getRun = async (app: FastifyInstance, id: string) => (await app.inject(`/api/v1/runs/${id}`)).json() as RunView;
const createRun = async (app: FastifyInstance, candidateBuild: string, profiles = ['standard']) =>
  (await post(app, runsUrl, { candidateBuild, flowId: 'checkout-v1', profiles })).json().runId as string;

async function pollUntil(app: FastifyInstance, id: string, done: (v: RunView) => boolean, timeoutMs = 60_000): Promise<RunView> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const view = await getRun(app, id);
    if (done(view) || Date.now() > deadline) return view;
    await new Promise((r) => setTimeout(r, 200));
  }
}
const pollUntilTerminal = (app: FastifyInstance, id: string) => pollUntil(app, id, (v) => TERMINAL.includes(v.run.status));

describe('HTTP API', () => {
  test('config binds loopback only', () => {
    expect(loadConfig({}).host).toBe('127.0.0.1');
    expect(loadConfig({ HOST: '0.0.0.0' } as NodeJS.ProcessEnv).host).toBe('127.0.0.1');
  });

  test('options list opaque candidate builds and honest profile labels', async () => {
    const { app } = makeApp();
    const body = (await app.inject('/api/v1/options')).json();
    // Every label is a number only: nothing says what a build changed.
    expect(body.builds).toEqual(Array.from({ length: 19 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return { id: `cand-${n}`, label: `Candidate build ${n}` };
    }));
    expect(body.profiles.find((p: { id: string }) => p.id === 'zoom400').label).toContain('real Chromium zoom');
  });

  test('a build only runs with its own app’s flow', async () => {
    const { app } = makeApp();
    const res = await post(app, runsUrl, { candidateBuild: 'cand-12', flowId: 'checkout-v1', profiles: ['standard'] });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('build_flow_mismatch');
  });

  test('rejects invalid run requests with a typed error', async () => {
    const { app } = makeApp();
    const res = await post(app, runsUrl, { candidateBuild: 'cand-99', flowId: 'checkout-v1', profiles: ['standard'] });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('validation_error');
    expect((await app.inject({ method: 'POST', url: runsUrl, headers: { 'content-type': 'application/json' }, payload: '{bad' })).statusCode).toBe(400);
    expect((await app.inject('/api/v1/runs/run_nope')).statusCode).toBe(404);
  });

  test('create → poll → report with finding → review → restart → review still there', async () => {
    const { app, dataDir } = makeApp();
    const created = await post(app, runsUrl, { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard'] });
    expect(created.statusCode).toBe(202);
    const view = await pollUntilTerminal(app, created.json().runId);
    expect(view.run.status).toBe('completed');
    expect(view.reviews).toEqual([]);
    const findingId = view.run.findings[0]!.id;

    const saved = await post(app, `/api/v1/findings/${findingId}/reviews`, { disposition: 'confirmed_regression', action: 'fix_before_release', note: 'Seen' });
    expect(saved.statusCode).toBe(201);
    expect(saved.json()).toMatchObject({ revision: 1, findingId });

    const restarted = makeApp(dataDir).app;
    expect((await getRun(restarted, view.run.id)).reviews[0]).toMatchObject({ disposition: 'confirmed_regression', revision: 1, note: 'Seen' });

    await post(restarted, `/api/v1/findings/${findingId}/reviews`, { disposition: 'needs_investigation', action: 'investigate', note: '<b>html</b>' });
    const latest = (await getRun(restarted, view.run.id)).reviews;
    expect(latest).toHaveLength(1);
    expect(latest[0]).toMatchObject({ revision: 2, note: '<b>html</b>' });
  });

  test('review validation: oversize note 400, bad disposition 400, unknown finding 404', async () => {
    const { app } = makeApp();
    const view = await pollUntilTerminal(app, await createRun(app, 'cand-02'));
    const url = `/api/v1/findings/${view.run.findings[0]!.id}/reviews`;
    expect((await post(app, url, { disposition: 'confirmed_regression', action: 'backlog', note: 'x'.repeat(2001) })).statusCode).toBe(400);
    expect((await post(app, url, { disposition: 'great', action: 'backlog' })).statusCode).toBe(400);
    expect((await post(app, '/api/v1/findings/fnd_nope/reviews', { disposition: 'false_alarm', action: 'no_action' })).statusCode).toBe(404);
  });

  test('artifact download serves registered bytes and 404s path-like IDs', async () => {
    const { app } = makeApp();
    const view = await pollUntilTerminal(app, await createRun(app, 'cand-01'));
    const ref = view.run.artifacts[0]!;
    const res = await app.inject(`/api/v1/artifacts/${ref.id}/download`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(createHash('sha256').update(res.rawPayload).digest('hex')).toBe(ref.sha256);
    expect((await app.inject('/api/v1/artifacts/..%2F..%2Fetc%2Fpasswd/download')).statusCode).toBe(404);
    expect((await app.inject('/api/v1/artifacts/art_00000000-0000-0000-0000-000000000000/download')).statusCode).toBe(404);
  });

  test('second run is queued while the first runs', async () => {
    const { app } = makeApp();
    const a = await createRun(app, 'cand-02');
    const b = await createRun(app, 'cand-01');
    expect((await getRun(app, b)).run.status).toBe('queued');
    expect((await pollUntilTerminal(app, a)).run.status).toBe('completed');
    expect((await pollUntilTerminal(app, b)).run.status).toBe('completed');
  });

  test('cancel: 202 then cancelled on a running run, 409 once finished, queued run cancelled directly', async () => {
    const { app } = makeApp();
    const a = await createRun(app, 'cand-02');
    const b = await createRun(app, 'cand-01');
    await pollUntil(app, a, (v) => v.run.status === 'running');
    expect((await post(app, `/api/v1/runs/${b}/cancel`, {})).statusCode).toBe(202);
    expect((await getRun(app, b)).run.status).toBe('cancelled');
    expect((await post(app, `/api/v1/runs/${a}/cancel`, {})).statusCode).toBe(202);
    expect((await pollUntilTerminal(app, a)).run.status).toBe('cancelled');
    expect((await post(app, `/api/v1/runs/${a}/cancel`, {})).statusCode).toBe(409);
    expect((await post(app, '/api/v1/runs/run_nope/cancel', {})).statusCode).toBe(404);
  });

  test('candidate store down: run is partial and inconclusive, not a regression', async () => {
    const { app } = makeApp(undefined, `http://127.0.0.1:${await unusedPort()}`);
    const view = await pollUntilTerminal(app, await createRun(app, 'cand-02'));
    expect(view.run.status).toBe('partial');
    expect(view.run.pairs[0]!.comparison).toBe('inconclusive');
    expect(view.run.findings).toEqual([]);
  });

  test('/health/ready is 503 when the candidate store is down, 200 when both are up', async () => {
    const up = makeApp().app;
    expect((await up.inject('/health/ready')).json()).toEqual({ api: 'ok', baseline: 'ok', candidate: 'ok' });
    const down = makeApp(undefined, `http://127.0.0.1:${await unusedPort()}`).app;
    const res = await down.inject('/health/ready');
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ api: 'ok', baseline: 'ok', candidate: 'down' });
  });

  test('recent runs list is newest first', async () => {
    const { app } = makeApp();
    const a = await createRun(app, 'cand-01');
    await pollUntilTerminal(app, a);
    const b = await createRun(app, 'cand-01');
    await pollUntilTerminal(app, b);
    expect((await app.inject('/api/v1/runs')).json().runs.map((r: { id: string }) => r.id)).toEqual([b, a]);
    expect((await app.inject('/api/v1/runs?all=1')).json().runs.map((r: { id: string }) => r.id)).toEqual([b, a]);
  });
});
