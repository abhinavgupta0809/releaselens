import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type CandidateBuildId, flowIdOfBuild, FlowSchema, SCENARIOS } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { executeFlow, type ExecuteOptions } from '../src/index';

// Decision 0012: what real Chromium observes on each demo scenario build.

const root = resolve(import.meta.dirname, '../../..');
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-08' });
const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const PROFILES_RUN = ['standard', 'small_screen', 'keyboard', 'pointer_cancel', 'double_press'] as const;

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

async function run(origin: string, flowId: string, profileId: ExecuteOptions['profileId']) {
  const flow = FlowSchema.parse(json(`fixtures/flows/${flowId}.json`));
  const { sessionId } = await (await fetch(`${origin}/__fixture/sessions`, { method: 'POST' })).json();
  return executeFlow({
    browser, flow, values: json(`fixtures/data/${flow.fixtureRef}.json`), profileId, origin,
    session: { cookieName: 'rl_fixture_session', sessionId }, signal: new AbortController().signal,
    timeouts: { actionMs: 1_500, navigationMs: 5_000 }, capture: async ({ stepId, stage }) => `${stepId}_${stage}`,
  });
}

type Expected = Partial<Record<(typeof PROFILES_RUN)[number], [step: string, reason: string]>>;
const all = (step: string, reason: string): Expected => Object.fromEntries(PROFILES_RUN.map((p) => [p, [step, reason]]));
const EXPECTED: Partial<Record<CandidateBuildId, Expected>> = {
  'cand-08': { small_screen: ['submit', 'target_hidden'] },
  'cand-09': { keyboard: ['submit', 'not_keyboard_reachable'] },
  'cand-10': {},
  'cand-11': { pointer_cancel: ['submit', 'pointer_not_cancellable'] },
  'cand-12': all('submit', 'target_disabled'),
  'cand-13': { keyboard: ['slot', 'not_keyboard_activatable'] },
  'cand-14': {},
  'cand-15': { small_screen: ['submit', 'target_hidden'] },
  'cand-16': { small_screen: ['submit', 'target_hidden'] },
  'cand-17': { pointer_cancel: ['submit', 'pointer_not_cancellable'] },
  'cand-18': {},
  'cand-19': { keyboard: ['submit', 'not_keyboard_reachable'] },
  // Decision 0017: one shows only when zoomed (zoom.test.ts), the other only when pressed twice.
  'cand-20': {},
  'cand-21': { double_press: ['submit', 'repeated_submission'] },
};

describe.each(SCENARIOS)('$id baseline', ({ flowId }) => {
  test.each(PROFILES_RUN)('completes under %s', async (profile) => {
    const r = await run(origins.baseline, flowId, profile);
    expect(r.steps.filter((s) => s.status !== 'passed'), JSON.stringify(r.error)).toEqual([]);
    expect(r.outcome).toBe('completed');
  });

  // The reason reflow320's evidence was unusable: the control was below the fold, so the screenshot couldn't show it.
  test('the final control is fully on screen in the small-screen viewport without scrolling', async () => {
    const flow = FlowSchema.parse(json(`fixtures/flows/${flowId}.json`));
    const submit = flow.steps.find((s) => s.id === 'submit')!;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const { sessionId } = await (await fetch(`${origins.baseline}/__fixture/sessions`, { method: 'POST' })).json();
    await context.addCookies([{ name: 'rl_fixture_session', value: sessionId, url: origins.baseline }]);
    const post = (path: string, form: Record<string, string>) => context.request.post(`${origins.baseline}${path}`, { form });
    if (flowId === 'checkout-v1') {
      await post('/cart/items', { productId: 'canvas-bag' });
      await post('/checkout/review', { fullName: 'Ada Testperson', address: '1 Synthetic Way, Testville' });
      await page.goto(`${origins.baseline}/review`);
    } else if (flowId === 'booking-v1') {
      await post('/clinic/doctor', { doctorId: 'rivera' });
      await post('/clinic/slot', { slotId: '1030' });
      await post('/clinic/details', { fullName: 'Ada Testperson', phone: '555-0100' });
      await page.goto(`${origins.baseline}/clinic/review`);
    } else {
      await post('/event/details', { fullName: 'Ada Testperson', email: 'ada@example.test' });
      await page.goto(`${origins.baseline}/event/review`);
    }
    if (submit.type !== 'activate' || submit.target.by !== 'role') throw new Error('unexpected submit step');
    const box = (await page.getByRole('button', { name: submit.target.name, exact: true }).boundingBox())!;
    await context.close();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });
});

describe.each(Object.entries(EXPECTED) as [CandidateBuildId, Expected][])('%s', (build, expected) => {
  test.each(PROFILES_RUN)('%s', async (profile) => {
    await fetch(`${origins.candidate}/__fixture/build`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ build }) });
    const r = await run(origins.candidate, flowIdOfBuild(build), profile);
    const failed = r.steps.find((s) => s.status === 'failed');
    expect(failed ? [failed.stepId, failed.failure!.reason] : null).toEqual(expected[profile] ?? null);
  });
});
