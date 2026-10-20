import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  CreateRunInputSchema,
  FindingAnalysisSchema,
  FlowSchema,
  ReviewInputSchema,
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
