import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { FlowSchema, StepObservationSchema, type Flow, type StepObservation } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { executeFlow, type ExecuteOptions, type ExecutionResult } from '../src/index';

const root = resolve(import.meta.dirname, '../../..');
const checkout = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const values = JSON.parse(readFileSync(resolve(root, 'fixtures/data/checkout-standard-v1.json'), 'utf8'));

const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-01' });

// A tiny page for keyboard behaviour the demo store does not seed: a control
// that takes focus but ignores Enter, and a heading the flow tries to activate.
const PLAIN_PAGE = `<!doctype html><html lang="en"><head><title>Keyboard probe</title></head><body>
<a href="/plain">Home</a>
<h1>Probe</h1>
<div role="button" tabindex="0" onclick="document.getElementById('out').textContent='clicked'">Save draft</div>
<p id="out"></p>
</body></html>`;
const plain: Server = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(PLAIN_PAGE));

let browser: Browser;
let origins: { baseline: string; candidate: string; plain: string };

beforeAll(async () => {
  origins = {
    baseline: await baseline.listen({ host: '127.0.0.1', port: 0 }),
    candidate: await candidate.listen({ host: '127.0.0.1', port: 0 }),
    plain: await new Promise<string>((done) => plain.listen(0, '127.0.0.1', () => {
      done(`http://127.0.0.1:${(plain.address() as { port: number }).port}`);
    })),
  };
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await baseline.close();
  await candidate.close();
  await new Promise((done) => plain.close(done));
});

type Run = ExecutionResult & { stages: Record<string, string[]> };

async function execute(origin: string, flow: Flow, profileId: ExecuteOptions['profileId'], withSession: boolean): Promise<Run> {
  const stages: Record<string, string[]> = {};
  const session = withSession
    ? { cookieName: 'rl_fixture_session', sessionId: (await (await fetch(`${origin}/__fixture/sessions`, { method: 'POST' })).json()).sessionId }
    : null;
  const result = await executeFlow({
    browser, flow, values, profileId, origin, session, signal: new AbortController().signal,
    timeouts: { actionMs: 2_000, navigationMs: 5_000 },
    capture: async ({ stepId, stage }) => {
      (stages[stepId] ??= []).push(stage);
      return `shot_${stepId}_${stage}`;
    },
  });
  return { ...result, stages };
}

async function store(build: 'baseline' | 'cand-04' | 'cand-05', profileId: ExecuteOptions['profileId']) {
  if (build === 'baseline') return execute(origins.baseline, checkout, profileId, true);
  await candidate.inject({ method: 'PUT', url: '/__fixture/build', payload: { build } });
  return execute(origins.candidate, checkout, profileId, true);
}

const step = (r: Run, id: string): StepObservation => r.steps.find((s) => s.stepId === id)!;

const probeFlow = (target: Flow['steps'][number]): Flow => FlowSchema.parse({
  schemaVersion: 1, id: 'probe', name: 'Probe', task: 'Probe keyboard semantics', fixtureRef: 'none',
  steps: [{ id: 'open', type: 'navigate', path: '/plain' }, target],
});

describe('keyboard profile against the real demo store', () => {
  test('baseline completes with keyboard only and records the focus sequence', async () => {
    const r = await store('baseline', 'keyboard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'completed', error: null });
    expect(r.steps.every((s) => s.status === 'passed')).toBe(true);

    const submit = step(r, 'submit');
    expect(submit.keyboard).toMatchObject({ reachedTarget: true, stoppedBy: 'reached', activationKey: 'Enter', activationEffect: 'navigation' });
    const last = submit.keyboard!.focusSequence.at(-1)!;
    expect(last).toMatchObject({ key: 'Tab', role: 'button', name: 'Place order', hasFocus: true, isTarget: true });
    // Only the final stop is the target; the stops before it are real tab stops on the page.
    expect(submit.keyboard!.focusSequence.slice(0, -1).every((s) => !s.isTarget)).toBe(true);
    expect(submit.keyboard!.focusSequence.map((s) => s.name)).toContain('View cart');

    // Typing goes to the field that Tab reached; the next field is one Tab away.
    expect(step(r, 'name').keyboard).toMatchObject({ reachedTarget: true, activationKey: null, activationEffect: null });
    expect(step(r, 'address').keyboard!.focusSequence).toEqual([
      { key: 'Tab', role: 'textbox', name: 'Address', hasFocus: true, isTarget: true },
    ]);
    // Target size is measured for acted-on targets as evidence only; it never fails a step.
    expect(submit.targetSize).toMatchObject({ minimumCssPx: 24, belowMinimum: false, spacing: null });
    expect(step(r, 'cart').targetSize).toMatchObject({ belowMinimum: expect.any(Boolean) });
    expect(step(r, 'open').targetSize).toBeUndefined();
    // Every observation, keyboard evidence included, satisfies the shared contract.
    for (const s of r.steps) StepObservationSchema.parse(s);
  });

  test('cand-04 completes in the standard pointer profile', async () => {
    const r = await store('cand-04', 'standard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'completed' });
    expect(step(r, 'submit').keyboard).toBeUndefined();
    expect(step(r, 'submit').targetSize).toMatchObject({ belowMinimum: false });
  });

  test('cand-04 is blocked in the keyboard profile: Place order is never reached by Tab', async () => {
    const r = await store('cand-04', 'keyboard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'blocked', error: null });
    const submit = step(r, 'submit');
    expect(submit).toMatchObject({
      status: 'failed',
      failure: { reason: 'not_keyboard_reachable' },
      targetFacts: { matchCount: 1, visible: true, enabled: true },
      keyboard: { reachedTarget: false, stoppedBy: 'cycle', activationKey: null, activationEffect: null },
    });
    expect(submit.failure!.message).toMatch(/button "Place order".*never received focus from Tab; focus returned to its first stop/);
    expect(submit.keyboard!.focusSequence.some((s) => s.name === 'Place order')).toBe(false);
    expect(r.stages.submit).toContain('failure');
    // Steps after the failure did not run and are not counted as passed.
    expect(step(r, 'success').status).toBe('not_executed');
    // The steps before submit really ran by keyboard.
    expect(step(r, 'review').keyboard?.activationEffect).toBe('navigation');
  });
});

describe('keyboard profile against the seeded activation defect (cand-05)', () => {
  test('cand-05 completes in the standard pointer profile', async () => {
    const r = await store('cand-05', 'standard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'completed' });
  });

  test('cand-05 is blocked in the keyboard profile: Place order takes focus but Enter does nothing', async () => {
    const r = await store('cand-05', 'keyboard');
    expect(r).toMatchObject({ status: 'finished', outcome: 'blocked', error: null });
    const submit = step(r, 'submit');
    expect(submit).toMatchObject({
      status: 'failed',
      failure: { reason: 'not_keyboard_activatable' },
      targetFacts: { matchCount: 1, visible: true, enabled: true },
      keyboard: { reachedTarget: true, stoppedBy: 'reached', activationKey: 'Enter', activationEffect: 'none' },
    });
    // Focus really landed on the control by Tab before Enter was pressed.
    expect(submit.keyboard!.focusSequence.at(-1)).toMatchObject({ key: 'Tab', role: 'button', name: 'Place order', isTarget: true });
    expect(r.stages.submit).toContain('failure');
    expect(step(r, 'success').status).toBe('not_executed');
  });
});

describe('keyboard profile classifications', () => {
  test('a focusable control that ignores Enter is not_keyboard_activatable', async () => {
    const flow = probeFlow({ id: 'save', type: 'activate', target: { by: 'role', role: 'button', name: 'Save draft', exact: true } });
    const r = await execute(origins.plain, flow, 'keyboard', false);
    expect(r).toMatchObject({ status: 'finished', outcome: 'blocked' });
    expect(step(r, 'save')).toMatchObject({
      status: 'failed',
      failure: { reason: 'not_keyboard_activatable' },
      keyboard: { reachedTarget: true, activationKey: 'Enter', activationEffect: 'none' },
    });
    // The same control works with a pointer: this is a keyboard-only failure.
    expect((await execute(origins.plain, flow, 'standard', false)).outcome).toBe('completed');
  });

  test('an action without keyboard semantics is unsupported and the step is not executed', async () => {
    const flow = probeFlow({ id: 'poke', type: 'activate', target: { by: 'role', role: 'heading', name: 'Probe', exact: true } });
    const r = await execute(origins.plain, flow, 'keyboard', false);
    expect(r).toMatchObject({ status: 'unsupported', outcome: 'inconclusive' });
    expect(step(r, 'poke')).toMatchObject({ status: 'not_executed', failure: { reason: 'unsupported_action' } });
    expect(step(r, 'poke').failure!.message).toMatch(/no pointer fallback/);
  });
});

describe('keyboard profile never moves focus or clicks programmatically', () => {
  test('no Playwright focus/click/fill/dispatch call is made during a keyboard run (spy)', async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const protos = {
      Page: Object.getPrototypeOf(page),
      Frame: Object.getPrototypeOf(page.mainFrame()),
      Locator: Object.getPrototypeOf(page.locator('body')),
      ElementHandle: Object.getPrototypeOf((await page.$('html'))!),
    };
    await ctx.close();
    const banned = ['focus', 'click', 'dblclick', 'tap', 'check', 'uncheck', 'setChecked', 'fill', 'dispatchEvent', 'selectOption', 'pressSequentially', 'type', 'press'];
    const calls: string[] = [];
    const restore: (() => void)[] = [];
    for (const [name, proto] of Object.entries(protos)) {
      for (const method of banned) {
        const original = proto[method];
        if (typeof original !== 'function') continue;
        proto[method] = function (this: unknown, ...args: unknown[]) {
          calls.push(`${name}.${method}`);
          return original.apply(this, args);
        };
        restore.push(() => { proto[method] = original; });
      }
    }
    try {
      const r = await store('baseline', 'keyboard');
      expect(r.outcome).toBe('completed');
    } finally {
      restore.forEach((undo) => undo());
    }
    expect(calls).toEqual([]);
  });

  test('the keyboard module has no focus, click, fill, dispatch or force calls (source review)', () => {
    const source = readFileSync(resolve(import.meta.dirname, '../src/keyboard.ts'), 'utf8');
    expect(source).not.toMatch(/\.(focus|click|dblclick|tap|check|fill|dispatchEvent|selectOption|evaluate|evaluateHandle)\(/);
    expect(source).not.toMatch(/force\s*:/);
    expect(source).toMatch(/page\.keyboard\.press\(/);
  });
});
