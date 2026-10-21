import { describe, expect, test } from 'vitest';
import {
  type AnalysisProvider, BudgetError, ProviderResponseError, createExplainerFromEnv, createLiveExplainer, estimateCostUsd, type SpendLedger, withBudget,
} from '../src/index';
import { analysis, bundle, finding, pair, response, run } from './fixtures';

const memoryLedger = (spent = 0): SpendLedger & { entries: unknown[] } => {
  const entries: { costUsd: number }[] = [];
  return {
    entries,
    spentUsd: async () => spent + entries.reduce((sum, e) => sum + e.costUsd, 0),
    record: async (entry) => void entries.push(entry),
  };
};

const counting = (model = 'claude-haiku-5-5') => {
  let calls = 0;
  const provider: AnalysisProvider = {
    model,
    analyze: async () => {
      calls += 1;
      return { raw: response([analysis()]), usage: { inputTokens: 10_000, outputTokens: 1_000 } };
    },
  };
  return { provider, calls: () => calls };
};
const req = { system: 's', user: 'u', images: [], codeContext: false, signal: new AbortController().signal };

describe('estimateCostUsd', () => {
  test('uses the Haiku 5.5 rate card chosen by prompt length', () => {
    expect(estimateCostUsd('claude-haiku-5-5', { inputTokens: 10_000, outputTokens: 1_000 })).toBeCloseTo(0.0015, 10);
    expect(estimateCostUsd('claude-haiku-5-5', { inputTokens: 200_000, outputTokens: 1_000 })).toBeCloseTo(0.1025, 10);
  });

  test('returns null for a model without a dated price', () => {
    expect(estimateCostUsd('claude-opus-5-5', { inputTokens: 1, outputTokens: 1 })).toBeNull();
  });
});

describe('withBudget', () => {
  test('records the estimated cost of each successful call', async () => {
    const ledger = memoryLedger();
    const { provider } = counting();
    await withBudget(provider, ledger, 10).analyze(req);
    expect(ledger.entries).toEqual([expect.objectContaining({ model: 'claude-haiku-5-5', inputTokens: 10_000, outputTokens: 1_000, costUsd: expect.closeTo(0.0015, 10) })]);
  });

  test('refuses before calling when the worst-case cost would exceed the budget', async () => {
    const { provider, calls } = counting();
    const guarded = withBudget(provider, memoryLedger(9.995), 10);
    await expect(guarded.analyze(req)).rejects.toMatchObject({ code: 'budget_exhausted' });
    expect(calls()).toBe(0);
  });

  test('refuses a model it cannot price', async () => {
    const { provider, calls } = counting('claude-opus-5-5');
    await expect(withBudget(provider, memoryLedger(), 10).analyze(req)).rejects.toBeInstanceOf(BudgetError);
    expect(calls()).toBe(0);
  });
});

describe('withBudget counts calls that fail after being billed', () => {
  const throwing = (err: Error): AnalysisProvider => ({ model: 'claude-haiku-5-5', analyze: async () => { throw err; } });

  test('a failure that carries usage (refusal, max_tokens) is recorded at that usage', async () => {
    const ledger = memoryLedger();
    const err = new ProviderResponseError('truncated at max_tokens', { inputTokens: 10_000, outputTokens: 16_000 });
    await expect(withBudget(throwing(err), ledger, 10).analyze(req)).rejects.toThrow('max_tokens');
    expect(ledger.entries).toEqual([expect.objectContaining({ outputTokens: 16_000, costUsd: expect.closeTo(0.009, 10) })]);
  });

  test('a rejected request (HTTP error, not billed) records nothing', async () => {
    const ledger = memoryLedger();
    const err = new ProviderResponseError('400 bad request', null, false);
    await expect(withBudget(throwing(err), ledger, 10).analyze(req)).rejects.toThrow();
    expect(ledger.entries).toEqual([]);
  });

  test('an unknown failure (timeout, dropped connection) is recorded at the worst case', async () => {
    const ledger = memoryLedger();
    await expect(withBudget(throwing(new Error('Request timed out')), ledger, 10).analyze(req)).rejects.toThrow();
    expect(ledger.entries).toEqual([expect.objectContaining({ inputTokens: 100_000, outputTokens: 16_000 })]);
  });
});

describe('budget in the explainer', () => {
  test('an exhausted budget shows AI unavailable with the budget reason', async () => {
    const { provider } = counting();
    const e = await createLiveExplainer(withBudget(provider, memoryLedger(10), 10), async () => undefined)({
      run, pair, finding, bundle, readImage: async () => Buffer.from('x'),
    });
    expect(e).toMatchObject({ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'budget_exhausted' });
  });

  test('a key and model without AI_BUDGET_USD is refused, not run unbounded', async () => {
    const explain = createExplainerFromEnv({ ANTHROPIC_API_KEY: 'sk-x', AI_MODEL: 'claude-haiku-5-5' }, { saveModelCall: async () => undefined, ledger: memoryLedger() });
    const e = await explain({ run, pair, finding, bundle, readImage: async () => Buffer.from('x') });
    expect(e).toMatchObject({ provenance: 'unavailable', unavailableReason: 'AI_BUDGET_USD not configured' });
  });
});
