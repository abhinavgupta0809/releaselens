import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  CreateRunInputSchema,
  FindingAnalysisSchema,
  FlowSchema,
  ReviewInputSchema,
  RunSchema,
} from '../src/index';

const root = resolve(import.meta.dirname, '../../..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const checkout = readJson('fixtures/flows/checkout-v1.json') as { steps: unknown[] };
const withStep = (step: unknown) => ({ ...checkout, steps: [...checkout.steps, step] });

const obs = { text: 'The Place order button stayed disabled.', evidenceIds: ['obs:a:submit'] };
const validAnalysis = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  title: 'Order cannot be placed',
  stepId: 'submit',
  profileId: 'standard',
  proposedCategory: 'task_blocker',
  summary: 'The candidate never confirmed the order.',
  observations: [obs],
  userImpact: {
    statement: 'A shopper cannot finish checkout.',
    affectedCondition: 'Standard pointer profile',
    proposedImpact: 'blocked',
    evidenceIds: ['obs:a:submit'],
  },
  suggestedCause: null,
  uncertainties: [],
  nextChecks: [],
  ...overrides,
});

describe('flow schema', () => {
  test('checkout flow fixture parses and ends with the success assertion', () => {
    const flow = FlowSchema.parse(checkout);
    expect(flow.steps.at(-1)).toMatchObject({ id: 'success', type: 'assertVisible' });
    expect(flow.steps.map((s) => s.id)).toContain('submit');
  });

  test('rejects executable or unknown step types', () => {
    expect(() => FlowSchema.parse(withStep({ id: 'x', type: 'evaluate', script: 'alert(1)' }))).toThrow();
  });

  test('rejects extra properties and absolute navigate URLs', () => {
    expect(() => FlowSchema.parse(withStep({ id: 'x', type: 'checkpoint', label: 'a', force: true }))).toThrow();
    expect(() => FlowSchema.parse(withStep({ id: 'x', type: 'navigate', path: 'https://evil.test/' }))).toThrow();
  });
});

describe('create-run input', () => {
  test('rejects baseline as candidate, empty and duplicate profiles', () => {
    const bad = [
      { candidateBuild: 'baseline', flowId: 'checkout-v1', profiles: ['standard'] },
      { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: [] },
      { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard', 'standard'] },
    ];
    for (const input of bad) expect(CreateRunInputSchema.safeParse(input).success).toBe(false);
    expect(
      CreateRunInputSchema.safeParse({ candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard', 'reflow320'] })
        .success,
    ).toBe(true);
  });
});

describe('custom targets (decision 0004)', () => {
  const custom = { target: 'custom', baselineUrl: 'http://localhost:5000', candidateUrl: 'http://localhost:5001', flow: checkout, profiles: ['standard'] };

  test('custom input needs both URLs and a valid flow; extra origins default to none', () => {
    const parsed = CreateRunInputSchema.parse(custom);
    expect(parsed).toMatchObject({ target: 'custom', baselineAlsoAllow: [], candidateAlsoAllow: [] });
    expect(CreateRunInputSchema.safeParse({ ...custom, candidateUrl: '' }).success).toBe(false);
    expect(CreateRunInputSchema.safeParse({ ...custom, flow: withStep({ id: 'x', type: 'runScript', code: '1' }) }).success).toBe(false);
    expect(CreateRunInputSchema.safeParse({ ...custom, values: { password: 'x' } }).success).toBe(false);
    expect(CreateRunInputSchema.safeParse({ ...custom, baselineAlsoAllow: Array(11).fill('http://localhost:1') }).success).toBe(false);
  });

  test('every recorded run manifest written before custom targets still parses as a demo run', () => {
    for (const id of ['run_mvhcpcp5_78a9ee', 'run_mvhcprzi_786dab', 'run_mvhcpu0d_eef169']) {
      const run = RunSchema.parse(readJson(`fixtures/recorded-runs/${id}/manifest.json`));
      expect(run.request.target).toBeUndefined();
      expect('candidateBuild' in run.request && run.request.candidateBuild).toMatch(/^cand-0\d$/);
    }
  });

  test('manifests written before the keyboard profile parse unchanged; new keyboard evidence parses too (decision 0007)', () => {
    const old = readJson('fixtures/recorded-runs/run_mvhcpcp5_78a9ee/manifest.json') as {
      pairs: { baseline: { steps: Record<string, unknown>[] } | null }[];
    };
    const parsed = RunSchema.parse(old);
    const steps = parsed.pairs.flatMap((p) => p.baseline?.steps ?? []);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.every((s) => s.keyboard === undefined && s.targetSize === undefined)).toBe(true);

    const withKeyboard = structuredClone(old);
    Object.assign(withKeyboard.pairs[0]!.baseline!.steps[1]!, {
      keyboard: {
        direction: 'forward', maxPresses: 40, reachedTarget: false, stoppedBy: 'cycle', activationKey: null, activationEffect: null,
        focusSequence: [{ key: 'Tab', role: 'link', name: 'Demo Store', hasFocus: true, isTarget: false }],
      },
      targetSize: { width: 20, height: 20, minimumCssPx: 24, belowMinimum: true, spacing: 'clear', exceptionsNotEvaluated: ['inline'] },
      failure: { reason: 'not_keyboard_reachable', message: 'x' },
    });
    expect(RunSchema.safeParse(withKeyboard).success).toBe(true);
    expect(CreateRunInputSchema.safeParse({ candidateBuild: 'cand-04', flowId: 'checkout-v1', profiles: ['standard', 'keyboard', 'reflow320', 'zoom400'] }).success).toBe(true);
  });
});

describe('review input', () => {
  test('bounds note length and dispositions', () => {
    expect(
      ReviewInputSchema.safeParse({ disposition: 'confirmed_regression', action: 'fix_before_release', note: 'x'.repeat(2001) })
        .success,
    ).toBe(false);
    expect(ReviewInputSchema.safeParse({ disposition: 'looks_fine', action: 'no_action' }).success).toBe(false);
    expect(ReviewInputSchema.parse({ disposition: 'false_alarm', action: 'no_action' }).note).toBe('');
  });
});

describe('finding analysis', () => {
  test('accepts a bounded analysis', () => {
    expect(FindingAnalysisSchema.safeParse(validAnalysis()).success).toBe(true);
  });

  test('enforces bounds and no HTML', () => {
    expect(FindingAnalysisSchema.safeParse(validAnalysis({ observations: Array(7).fill(obs) })).success).toBe(false);
    expect(FindingAnalysisSchema.safeParse(validAnalysis({ title: 'x'.repeat(121) })).success).toBe(false);
    expect(FindingAnalysisSchema.safeParse(validAnalysis({ summary: '<b>hi</b>' })).success).toBe(false);
  });
});
