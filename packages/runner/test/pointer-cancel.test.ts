import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { resolve } from 'node:path';
import { FlowSchema, StepObservationSchema, type Flow, type StepObservation } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { chooseReleasePoint, executeFlow, type ExecuteOptions, type ExecutionResult } from '../src/index';

// Pointer-cancellation profile (WCAG 2.2 SC 2.5.2, decision 0009): before each
// click, press the control, slide off, release outside it. If the page acts,
// the press could not be cancelled and the step fails.

const root = resolve(import.meta.dirname, '../../..');
const checkout = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const values = JSON.parse(readFileSync(resolve(root, 'fixtures/data/checkout-standard-v1.json'), 'utf8'));
const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-06' });

// A hover tooltip must not read as "the press acted"; a checkbox that toggles on press must.
const PROBE_PAGE = `<!doctype html><html lang="en"><head><title>Pointer probe</title>
<style>#tip{display:none} #hov:hover + #tip{display:block}</style></head><body>
<button id="hov" type="button">Hover me</button><p id="tip">A tooltip</p>
<input type="checkbox" id="box" onpointerdown="this.checked=!this.checked" onclick="event.preventDefault()"><label for="box">Subscribe</label>
<button id="arm" type="button" onpointerdown="window.armed=true">Send</button><p id="out"></p>
<script>document.addEventListener('pointerup', () => { if (window.armed) document.getElementById('out').textContent = 'Sent on release'; });</script>
</body></html>`;
const probe: Server = createServer((_req, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(PROBE_PAGE));

let browser: Browser;
let origins: { baseline: string; candidate: string; probe: string };
beforeAll(async () => {
  origins = {
    baseline: await baseline.listen({ host: '127.0.0.1', port: 0 }),
    candidate: await candidate.listen({ host: '127.0.0.1', port: 0 }),
    probe: await new Promise<string>((done) => probe.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${(probe.address() as { port: number }).port}`))),
  };
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await baseline.close();
  await candidate.close();
  await new Promise((done) => probe.close(done));
});

async function execute(origin: string, flow: Flow, profileId: ExecuteOptions['profileId'], withSession: boolean): Promise<ExecutionResult> {
  const session = withSession
    ? { cookieName: 'rl_fixture_session', sessionId: (await (await fetch(`${origin}/__fixture/sessions`, { method: 'POST' })).json()).sessionId }
    : null;
  return executeFlow({
    browser, flow, values, profileId, origin, session, signal: new AbortController().signal,
    timeouts: { actionMs: 2_000, navigationMs: 5_000 }, capture: async ({ stepId, stage }) => `shot_${stepId}_${stage}`,
  });
}
const step = (r: ExecutionResult, id: string): StepObservation => r.steps.find((s) => s.stepId === id)!;
const probeFlow = (target: Flow['steps'][number]): Flow => FlowSchema.parse({
  schemaVersion: 1, id: 'probe', name: 'Probe', task: 'Probe pointer cancellation', fixtureRef: 'none',
  steps: [{ id: 'open', type: 'navigate', path: '/' }, target],
});

describe('release point', () => {
  test('is 40 px outside the box, inside the viewport, preferring the right', () => {
    const vp = { width: 1280, height: 960 };
    expect(chooseReleasePoint({ x: 100, y: 100, width: 80, height: 30 }, vp)).toEqual({ x: 220, y: 115 });
    // No room on the right: left.
    expect(chooseReleasePoint({ x: 1200, y: 100, width: 80, height: 30 }, vp)).toEqual({ x: 1160, y: 115 });
    // As wide as the viewport: below.
    expect(chooseReleasePoint({ x: 0, y: 100, width: 1280, height: 30 }, vp)).toEqual({ x: 640, y: 170 });
    // No room anywhere: none.
    expect(chooseReleasePoint({ x: 0, y: 0, width: 1280, height: 960 }, vp)).toBeNull();
  });
});

describe('pointer-cancellation profile against the real demo store', () => {
  test('baseline completes: every activate step was pressed, slid off and released with no effect, then clicked', async () => {
    const r = await execute(origins.baseline, checkout, 'pointer_cancel', true);
    expect(r).toMatchObject({ status: 'finished', outcome: 'completed', error: null });
    const activates = r.steps.filter((s) => s.stepType === 'activate');
    expect(activates.length).toBeGreaterThan(2);
    for (const s of activates) {
      expect(s.pointerCancellation).toMatchObject({ effect: 'none' });
      const p = s.pointerCancellation!;
      expect(Math.hypot(p.releasedAt.x - p.pressedAt.x, p.releasedAt.y - p.pressedAt.y)).toBeGreaterThan(20);
    }
    for (const s of r.steps) StepObservationSchema.parse(s);
  });

  test('cand-06 completes with a mouse and with a keyboard: only a slide-off shows the defect', async () => {
    expect((await execute(origins.candidate, checkout, 'standard', true)).outcome).toBe('completed');
    expect((await execute(origins.candidate, checkout, 'keyboard', true)).outcome).toBe('completed');
  });

  test('cand-06 fails at Place order: the order was placed although the pointer was released off the button', async () => {
    const r = await execute(origins.candidate, checkout, 'pointer_cancel', true);
    expect(r).toMatchObject({ status: 'finished', outcome: 'blocked', error: null });
    const submit = step(r, 'submit');
    expect(submit).toMatchObject({ status: 'failed', failure: { reason: 'pointer_not_cancellable' }, pointerCancellation: { effect: 'navigation', actedOn: 'press' } });
    expect(submit.failure!.message).toMatch(/button "Place order" and slid the pointer 40 px off it; the page navigated before the button was released/);
    expect(step(r, 'success').status).toBe('not_executed');
    // Steps before Place order were cancellable and passed.
    expect(step(r, 'review')).toMatchObject({ status: 'passed', pointerCancellation: { effect: 'none' } });
  });
});

describe('pointer-cancellation classifications', () => {
  test('a hover tooltip is not an effect of the press', async () => {
    const r = await execute(origins.probe, probeFlow({ id: 'hover', type: 'activate', target: { by: 'role', role: 'button', name: 'Hover me', exact: true } }), 'pointer_cancel', false);
    expect(r.outcome).toBe('completed');
    expect(step(r, 'hover').pointerCancellation?.effect).toBe('none');
  });

  test('a checkbox that toggles on press is not cancellable (state change)', async () => {
    const r = await execute(origins.probe, probeFlow({ id: 'box', type: 'activate', target: { by: 'role', role: 'checkbox', name: 'Subscribe', exact: true } }), 'pointer_cancel', false);
    expect(step(r, 'box')).toMatchObject({ status: 'failed', failure: { reason: 'pointer_not_cancellable' }, pointerCancellation: { effect: 'state_change', actedOn: 'press' } });
  });

  test('a control that acts on a release anywhere is not cancellable either, and the phase says so', async () => {
    const r = await execute(origins.probe, probeFlow({ id: 'send', type: 'activate', target: { by: 'role', role: 'button', name: 'Send', exact: true } }), 'pointer_cancel', false);
    expect(step(r, 'send')).toMatchObject({ status: 'failed', failure: { reason: 'pointer_not_cancellable' }, pointerCancellation: { effect: 'content_change', actedOn: 'release_outside' } });
    expect(step(r, 'send').failure!.message).toMatch(/changed its content when the button was released there/);
  });
});
