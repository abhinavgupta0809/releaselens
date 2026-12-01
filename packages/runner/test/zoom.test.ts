import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type CandidateBuildId, flowIdOfBuild, FlowSchema } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { executeFlow, type ExecuteOptions, pngSize } from '../src/index';

// Decision 0016: real Chromium zoom, proved on every execution.
const root = resolve(import.meta.dirname, '../../..');
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-08' });
const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
let browser: Browser;
let origins: { baseline: string; candidate: string };
const requested: string[] = [];
beforeAll(async () => {
  baseline.addHook('onRequest', async (req) => { requested.push(req.url); });
  origins = { baseline: await baseline.listen({ host: '127.0.0.1', port: 0 }), candidate: await candidate.listen({ host: '127.0.0.1', port: 0 }) };
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await baseline.close();
  await candidate.close();
});

async function run(origin: string, flowId: string, profileId: ExecuteOptions['profileId']) {
  const flow = FlowSchema.parse(json(`fixtures/flows/${flowId}.json`));
  const { sessionId } = await (await fetch(`${origin}/__fixture/sessions`, { method: 'POST' })).json();
  const shots: { stepId: string; stage: string; png: Buffer }[] = [];
  const result = await executeFlow({
    browser, flow, values: json(`fixtures/data/${flow.fixtureRef}.json`), profileId, origin,
    session: { cookieName: 'rl_fixture_session', sessionId }, signal: new AbortController().signal,
    timeouts: { actionMs: 1_500, navigationMs: 5_000 }, capture: async (s) => { shots.push(s); return `${s.stepId}_${s.stage}`; },
  });
  return { ...result, shots };
}
const build = (id: CandidateBuildId) => fetch(`${origins.candidate}/__fixture/build`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ build: id }) });

describe.each([['zoom300', 3, 426], ['zoom400', 4, 320]] as const)('%s', (profile, factor, width) => {
  test.each(['checkout-v1', 'booking-v1', 'signup-v1'])('today’s %s finishes, at the zoom the browser confirms, with full-size pictures', async (flowId) => {
    const r = await run(origins.baseline, flowId, profile);
    expect(r.steps.filter((s) => s.status !== 'passed'), JSON.stringify(r.error)).toEqual([]);
    expect(r.measurements!.zoom).toMatchObject({ requested: factor, widthAt100: 1280, widthZoomed: width });
    expect(r.measurements!.zoom!.reported).toBeCloseTo(factor, 5);
    expect(r.measurements!.innerWidth).toBe(width);
    for (const s of r.shots) expect(pngSize(s.png)).toEqual({ width: 1280, height: 960 });
    expect(requested.some((u) => u.includes('zoom_setup'))).toBe(false);
  }, 40_000);

  test.each([
    ['cand-08', ['submit', 'target_hidden']], ['cand-10', null], ['cand-12', ['submit', 'target_disabled']], ['cand-14', null], ['cand-16', ['submit', 'target_hidden']], ['cand-18', null],
    ['cand-20', ['submit', 'target_covered']], ['cand-21', null],
  ] as const)('%s', async (id, expected) => {
    await build(id);
    const r = await run(origins.candidate, flowIdOfBuild(id), profile);
    const failed = r.steps.find((s) => s.status === 'failed');
    expect(failed ? [failed.stepId, failed.failure!.reason] : null).toEqual(expected);
  }, 40_000);
});

// Found in an evaluation run on 1 Dec: the browser never answers a capture that a page change interrupts, and the run froze.
test('a page that changes while its picture is being taken never freezes the run', async () => {
  await build('cand-21');
  for (let i = 0; i < 3; i += 1) {
    const r = await Promise.race([run(origins.candidate, 'checkout-v1', 'zoom300'), new Promise<null>((done) => setTimeout(() => done(null), 25_000))]);
    expect(r, `try ${i + 1} did not finish`).not.toBeNull();
    expect(r!.outcome).toBe('completed');
    for (const s of r!.shots) expect(pngSize(s.png)).toEqual({ width: 1280, height: 960 });
  }
}, 100_000);

test('cancelling while the zoomed browser opens ends as cancelled, not as a result', async () => {
  const flow = FlowSchema.parse(json('fixtures/flows/checkout-v1.json'));
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 50);
  const r = await executeFlow({ browser, flow, values: {}, profileId: 'zoom400', origin: origins.baseline, session: null, signal: stop.signal, capture: async () => 'x' });
  expect(r.status).toBe('cancelled');
}, 30_000);
