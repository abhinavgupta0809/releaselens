import { readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { FlowSchema, type CaptureStage, type StepObservation } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { executeFlow, type ExecutionResult } from '../src/index';

const root = resolve(import.meta.dirname, '../../..');
const flow = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const values = JSON.parse(readFileSync(resolve(root, 'fixtures/data/checkout-standard-v1.json'), 'utf8'));

const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-01' });
let browser: Browser;
let origins: { baseline: string; candidate: string };

beforeAll(async () => {
  origins = {
    baseline: await baseline.listen({ host: '127.0.0.1', port: 0 }),
    candidate: await candidate.listen({ host: '127.0.0.1', port: 0 }),
  };
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await baseline.close();
  await candidate.close();
});

type Shot = { id: string; stepId: string; stage: CaptureStage; png: Buffer };
type Run = ExecutionResult & { shots: Shot[] };

async function executeAgainst(origin: string, profileId: 'standard' | 'reflow320', signal = new AbortController().signal): Promise<Run> {
  const shots: Shot[] = [];
  let sessionId = 'none';
  try {
    sessionId = (await (await fetch(`${origin}/__fixture/sessions`, { method: 'POST' })).json()).sessionId;
  } catch {
    // Unreachable origin: the runner must report it, not the test helper.
  }
  const result = await executeFlow({
    browser, flow, values, profileId, origin, signal,
    session: { cookieName: 'rl_fixture_session', sessionId },
    timeouts: { actionMs: 2_000, navigationMs: 5_000 },
    capture: async ({ stepId, stage, png }) => {
      const id = `shot_${shots.length}`;
      shots.push({ id, stepId, stage, png });
      return id;
    },
  });
  return { ...result, shots };
}

async function run(build: 'baseline' | 'cand-01' | 'cand-02' | 'cand-03', profileId: 'standard' | 'reflow320', signal?: AbortSignal) {
  if (build === 'baseline') return executeAgainst(origins.baseline, profileId, signal);
  await candidate.inject({ method: 'PUT', url: '/__fixture/build', payload: { build } });
  return executeAgainst(origins.candidate, profileId, signal);
}

const step = (r: Run, id: string): StepObservation => r.steps.find((s) => s.stepId === id)!;
const stagesFor = (r: Run, id: string) => step(r, id).artifactIds.map((a) => r.shots.find((s) => s.id === a)!.stage);

async function unusedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));
  return port;
}

describe('executeFlow without a fixture session (custom target path)', () => {
  test('a fresh context completes the flow and reports no blocked origins', async () => {
    const result = await executeFlow({
      browser, flow, values, profileId: 'standard', origin: origins.baseline, signal: new AbortController().signal,
      session: null,
      timeouts: { actionMs: 2_000, navigationMs: 5_000 },
      capture: async () => 'shot',
    });
    expect(result).toMatchObject({ status: 'finished', outcome: 'completed', error: null, blockedOrigins: [] });
  });
});

describe('executeFlow against the real demo store', () => {
  test('baseline standard completes and captures before/after shots', async () => {
    const r = await run('baseline', 'standard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'completed', error: null });
    expect(r.steps.every((s) => s.status === 'passed')).toBe(true);
    expect(stagesFor(r, 'submit')).toEqual(['before', 'after']);
    expect(r.measurements).toMatchObject({ innerWidth: 1280, innerHeight: 960, devicePixelRatio: 1, screenshotWidth: 1280 });
  });

  test('cand-02 is blocked at submit by a disabled control', async () => {
    const r = await run('cand-02', 'standard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'blocked' });
    expect(step(r, 'submit')).toMatchObject({
      status: 'failed', failure: { reason: 'target_disabled' }, targetFacts: { matchCount: 1, enabled: false, visible: true },
    });
    expect(step(r, 'success').status).toBe('not_executed');
    expect(stagesFor(r, 'submit')).toContain('failure');
  });

  test('cand-01 benign build completes', async () => {
    expect((await run('cand-01', 'standard')).outcome).toBe('completed');
  });

  test('cand-03 completes at standard and is blocked by a hidden control at reflow320', async () => {
    expect((await run('cand-03', 'standard')).outcome).toBe('completed');
    const r = await run('cand-03', 'reflow320');
    expect(r.outcome).toBe('blocked');
    expect(step(r, 'submit')).toMatchObject({ failure: { reason: 'target_hidden' }, targetFacts: { matchCount: 0, hiddenMatchCount: 1 } });
    expect(r.measurements?.innerWidth).toBe(320);
  });

  test('baseline reflow320 completes', async () => {
    expect((await run('baseline', 'reflow320')).outcome).toBe('completed');
  });

  test('stopped server yields infrastructure_error, not blocked', async () => {
    const r = await executeAgainst(`http://127.0.0.1:${await unusedPort()}`, 'standard');
    expect(r).toMatchObject({ status: 'infrastructure_error', outcome: 'inconclusive' });
    expect(step(r, 'open').failure?.reason).toBe('navigation_error');
    expect(r.steps.slice(1).every((s) => s.status === 'not_executed')).toBe(true);
  });

  test('pre-aborted signal executes nothing', async () => {
    const r = await run('baseline', 'standard', AbortSignal.abort());
    expect(r.status).toBe('cancelled');
    expect(r.outcome).toBe('not_executed');
    expect(r.steps.every((s) => s.status === 'not_executed')).toBe(true);
  });

  test.each([5, 20, 50])('abort %i ms in (during browser setup) still returns promptly as cancelled', async (ms) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), ms);
    const started = Date.now();
    const r = await run('baseline', 'standard', controller.signal);
    expect(r.status).toBe('cancelled');
    expect(Date.now() - started).toBeLessThan(5_000);
  }, 10_000);

  test('abort during execution stops with cancelled and keeps earlier step results', async () => {
    const controller = new AbortController();
    const pending = run('cand-02', 'standard', controller.signal);
    setTimeout(() => controller.abort(), 1_500);
    const r = await pending;
    expect(r.status).toBe('cancelled');
    expect(step(r, 'open').status).toBe('passed');
    expect(step(r, 'success').status).toBe('not_executed');
  });
});
