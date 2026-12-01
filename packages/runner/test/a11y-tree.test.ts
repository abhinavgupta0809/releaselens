import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FlowSchema, StepObservationSchema, type Flow } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { diffAccessibilityTree } from '../../analysis/src/a11y-diff';
import { redactTypedValues } from '../src/a11y-tree';
import { executeFlow, type ExecuteOptions, type ExecutionResult } from '../src/index';

// Decision 0010: the accessibility tree is captured, read-only, at checkpoints in every profile.
const root = resolve(import.meta.dirname, '../../..');
const checkout = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const values = JSON.parse(readFileSync(resolve(root, 'fixtures/data/checkout-standard-v1.json'), 'utf8'));
const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-07' });

let browser: Browser;
let origins: { baseline: string; candidate: string };
beforeAll(async () => {
  origins = { baseline: await baseline.listen({ host: '127.0.0.1', port: 0 }), candidate: await candidate.listen({ host: '127.0.0.1', port: 0 }) };
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
  await baseline.close();
  await candidate.close();
});

async function execute(origin: string, flow: Flow, profileId: ExecuteOptions['profileId']): Promise<ExecutionResult> {
  const sessionId = (await (await fetch(`${origin}/__fixture/sessions`, { method: 'POST' })).json()).sessionId;
  return executeFlow({
    browser, flow, values, profileId, origin, session: { cookieName: 'rl_fixture_session', sessionId }, signal: new AbortController().signal,
    timeouts: { actionMs: 2_000, navigationMs: 5_000 }, capture: async ({ stepId, stage }) => `shot_${stepId}_${stage}`,
  });
}
const tree = (r: ExecutionResult) => r.steps.find((s) => s.stepId === 'review-state')!.accessibilityTree!;

test('redaction replaces longer values first, so a value that contains another is not half-replaced', () => {
  expect(redactTypedValues('Ada Lovelace lives at Ada Street', ['Ada', 'Ada Lovelace'])).toBe('[typed value] lives at [typed value] Street');
});

describe('accessibility tree at checkpoints', () => {
  test('only checkpoint steps carry a tree, and it matches the contract', async () => {
    const r = await execute(origins.baseline, checkout, 'standard');
    expect(r.outcome).toBe('completed');
    expect(r.steps.filter((s) => s.accessibilityTree).map((s) => s.stepId)).toEqual(['review-state']);
    expect(tree(r)).toMatchObject({ truncated: false });
    expect(tree(r).snapshot).toContain('button "Place order"');
    // The review page echoes the typed name and address; neither is kept.
    for (const v of Object.values(values) as string[]) expect(tree(r).snapshot).not.toContain(v);
    expect(tree(r).snapshot).toContain('Ship to: [typed value], [typed value]');
    for (const s of r.steps) StepObservationSchema.parse(s);
  });

  test('cand-07 completes every step, and its tree shows the lost link name and the lost list', async () => {
    const [b, c] = [await execute(origins.baseline, checkout, 'standard'), await execute(origins.candidate, checkout, 'standard')];
    expect(c).toMatchObject({ status: 'finished', outcome: 'completed' });
    const d = diffAccessibilityTree(tree(b).snapshot, tree(c).snapshot);
    expect(d.nameLost).toEqual([{ role: 'link', name: 'Marlow Goods' }]);
    expect(d.structureLost).toEqual(expect.arrayContaining(['list', 'listitem']));
    expect(d.roleChanged).toEqual([]);
  });

  test('cand-07 also completes with the keyboard: the change has no task impact', async () => {
    expect((await execute(origins.candidate, checkout, 'keyboard')).outcome).toBe('completed');
  });
});
