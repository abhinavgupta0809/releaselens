import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  type AnalysisProvider, createExplainerFromEnv, createLiveExplainer, deterministicExplainer, type ModelCallRecord, renderPrompt,
} from '../src/index';
import { analysis, bundle, finding, IDS, pair, response, run } from './fixtures';

const root = resolve(import.meta.dirname, '../../..');

// Test-only provider; never exported from src.
const fakeProvider = (behavior: () => Promise<unknown>, model = 'fake-model'): AnalysisProvider => ({
  model,
  analyze: async () => ({ raw: await behavior(), usage: { inputTokens: 10, outputTokens: 5 } }),
});

function harness() {
  const saved: { runId: string; findingId: string; record: ModelCallRecord }[] = [];
  const save = async (runId: string, findingId: string, record: ModelCallRecord) => {
    saved.push({ runId, findingId, record });
  };
  const input = { run, pair, finding, bundle, readImage: async () => Buffer.from('png-bytes') };
  return { saved, save, input };
}

describe('live explainer', () => {
  test('valid grounded response → live_ai, complete, model recorded', async () => {
    const { saved, save, input } = harness();
    const e = await createLiveExplainer(fakeProvider(async () => response([analysis()])), save)(input);
    expect(e).toMatchObject({ provenance: 'live_ai', status: 'complete', model: 'fake-model', promptVersion: 'finding-analysis/v2', summary: analysis().summary });
    expect(e.analysis).toEqual(analysis());
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ runId: 'run_test', findingId: 'fnd_test' });
    expect(saved[0]!.record.imageIds).toEqual(bundle.imageIds);
    expect(saved[0]!.record.imageSha256).toHaveLength(4);
  });

  test('response citing an evidence ID not in the bundle → invalid, raw preserved, AI unavailable shown', async () => {
    const { saved, save, input } = harness();
    const bad = response([analysis({ observations: [{ text: 'x', evidenceIds: ['obs:fake:123'] }] })]);
    const e = await createLiveExplainer(fakeProvider(async () => bad), save)(input);
    expect(e).toMatchObject({ provenance: 'unavailable', status: 'invalid', analysis: null });
    expect(e.validationErrors.join(' ')).toContain('obs:fake:123');
    expect(saved[0]!.record.raw).toEqual(bad);
  });

  test('provider throws → unavailable; pair comparison unchanged', async () => {
    const { saved, save, input } = harness();
    const e = await createLiveExplainer(fakeProvider(async () => { throw new Error('timeout after 45000 ms'); }), save)(input);
    expect(e).toMatchObject({ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'provider_error' });
    expect(pair.comparison).toBe('observed_regression');
    expect(saved[0]!.record.error).toContain('timeout');
  });

  test('images are sent with their evidence IDs, and no code context is declared', async () => {
    const { save, input } = harness();
    let seen: string[] = [];
    let codeContext: boolean | undefined;
    const provider: AnalysisProvider = {
      model: 'm',
      analyze: async (req) => {
        seen = req.images.map((i) => i.id);
        codeContext = req.codeContext;
        return { raw: response([analysis()]), usage: null };
      },
    };
    await createLiveExplainer(provider, save)(input);
    expect(seen).toEqual(bundle.imageIds);
    expect(codeContext).toBe(false);
  });
});

describe('createExplainerFromEnv', () => {
  const ledger = { spentUsd: async () => 0, record: async () => undefined };
  test('no key → deterministic explainer', () => {
    expect(createExplainerFromEnv({}, { saveModelCall: async () => undefined, ledger })).toBe(deterministicExplainer);
  });

  test('key without model → unavailable with reason', async () => {
    const { input } = harness();
    const e = await createExplainerFromEnv({ ANTHROPIC_API_KEY: 'sk-test-SECRET' }, { saveModelCall: async () => undefined, ledger })(input);
    expect(e).toMatchObject({ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'AI_MODEL not configured' });
  });

  test('saved model-call record never contains the API key', async () => {
    const { saved, save, input } = harness();
    const leaky = fakeProvider(async () => { throw new Error('auth failed for key sk-test-SECRET'); }, 'claude-haiku-5-5');
    const explain = createExplainerFromEnv({ ANTHROPIC_API_KEY: 'sk-test-SECRET', AI_MODEL: 'claude-haiku-5-5', AI_BUDGET_USD: '10' }, { saveModelCall: save, ledger, makeProvider: () => leaky });
    await explain(input);
    expect(JSON.stringify(saved)).not.toContain('sk-test-SECRET');
    expect(saved[0]!.record.error).toContain('[redacted]');
  });
});

describe('renderPrompt', () => {
  test('uses the versioned prompt files and fills every placeholder', () => {
    const { system, user, promptVersion } = renderPrompt(bundle, 'abc123');
    expect(promptVersion).toBe('finding-analysis/v2');
    expect(system).toBe(readFileSync(resolve(root, 'prompts/finding-analysis/v2/system.txt'), 'utf8'));
    expect(user).not.toMatch(/{{/);
    expect(user).toContain('FLOW VERSION: abc123');
    expect(user).toContain(IDS.candFailure);
    expect(user).toContain('CODE CONTEXT: none');
  });

  test('v2 states the no-diff rule for suggestedCause (BUILD_PLAN §10.3)', () => {
    const { system } = renderPrompt(bundle, 'abc123');
    expect(system).toContain('If CODE CONTEXT is none, set suggestedCause to null.');
  });

  test('v1 prompt files are kept unchanged for earlier records', () => {
    expect(readFileSync(resolve(root, 'prompts/finding-analysis/v1/system.txt'), 'utf8')).not.toContain('If CODE CONTEXT is none');
  });

  test('prompt contains no ground-truth description text or build IDs', () => {
    const truth = JSON.parse(readFileSync(resolve(root, 'eval/ground-truth/p0-cases.json'), 'utf8')) as { build: string; description: string }[];
    const { user, system } = renderPrompt(bundle, 'abc123');
    for (const c of truth) {
      expect(user + system).not.toContain(c.description);
      expect(user + system).not.toContain(c.build);
    }
  });
});
