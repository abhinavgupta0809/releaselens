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
    expect(e).toMatchObject({ provenance: 'live_ai', status: 'complete', model: 'fake-model', promptVersion: 'finding-analysis/v4', summary: analysis().summary });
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
    const { saved } = harness();
    await createLiveExplainer(provider, async (r, f, record) => { saved.push({ runId: r, findingId: f, record }); })(input);
    // The model sees short labels; the saved record keeps the real IDs and the label map.
    expect(seen).toEqual(['S1', 'S2', 'S3', 'S4']);
    expect(saved[0]!.record.imageIds).toEqual(bundle.imageIds);
    expect(saved[0]!.record.evidenceAliases).toMatchObject({ S1: bundle.imageIds[0], O1: bundle.items[0]!.id });
    expect(codeContext).toBe(false);
  });

  test('citations by short label are translated to real IDs before validation; the original output is saved as returned', async () => {
    const { saved, save, input } = harness();
    const byLabel = response([analysis({
      observations: [{ text: 'Place order was disabled for 8000 ms.', evidenceIds: ['O1', 'S2'] }],
      userImpact: { ...analysis().userImpact, evidenceIds: ['O1', 'O3'] },
    })]);
    const e = await createLiveExplainer(fakeProvider(async () => byLabel), save)(input);
    expect(e).toMatchObject({ provenance: 'live_ai', status: 'complete' });
    expect(e.analysis!.observations[0]!.evidenceIds).toEqual([IDS.candSubmit, IDS.candFailure]);
    expect(e.analysis!.userImpact.evidenceIds).toEqual([IDS.candSubmit, IDS.baseSuccess]);
    expect(saved[0]!.record.raw).toEqual(byLabel);
  });

  test('an unknown label stays unknown and is rejected, never guessed', async () => {
    const { save, input } = harness();
    const bad = response([analysis({ observations: [{ text: 'x', evidenceIds: ['O9'] }] })]);
    const e = await createLiveExplainer(fakeProvider(async () => bad), save)(input);
    expect(e).toMatchObject({ status: 'invalid' });
    expect(e.validationErrors.join(' ')).toContain('O9');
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
    const { system, user, promptVersion, aliases } = renderPrompt(bundle, 'abc123');
    expect(promptVersion).toBe('finding-analysis/v4');
    expect(system).toBe(readFileSync(resolve(root, 'prompts/finding-analysis/v4/system.txt'), 'utf8'));
    expect(user).not.toMatch(/{{/);
    expect(user).toContain('FLOW VERSION: abc123');
    expect(user).toContain('CODE CONTEXT: none');
    // v3: evidence is listed by short label; no real ID reaches the prompt text.
    expect(user).toContain('[O1] candidate · step "submit"');
    expect(user).toContain('[S2] candidate viewport screenshot, stage "failure"');
    for (const item of bundle.items) expect(user).not.toContain(item.id);
    expect(Object.keys(aliases)).toEqual(['O1', 'O2', 'O3', 'O4', 'S1', 'S2', 'S3', 'S4']);
    expect(new Set(Object.values(aliases))).toEqual(new Set(bundle.items.map((i) => i.id)));
  });

  test('v4 keeps the no-diff rule and the labels, and states the schema limits', () => {
    const { system } = renderPrompt(bundle, 'abc123');
    expect(system).toContain('If CODE CONTEXT is none, set suggestedCause to null.');
    expect(system).toMatch(/short labels in square brackets/);
    expect(system).toMatch(/at most 6 observations, 4 uncertainties and 4 next\s+checks/);
  });

  test('the limits stated in v4 match the output schema', async () => {
    const { FindingAnalysisSchema } = await import('@releaselens/contracts');
    const ok = (over: Parameters<typeof analysis>[0]) => FindingAnalysisSchema.safeParse(analysis(over)).success;
    const obs = (n: number) => Array.from({ length: n }, () => ({ text: 'x', evidenceIds: [IDS.candSubmit] }));
    const texts = (n: number) => Array.from({ length: n }, () => 'x');
    expect([ok({ observations: obs(6) }), ok({ observations: obs(7) })]).toEqual([true, false]);
    expect([ok({ uncertainties: texts(4) }), ok({ uncertainties: texts(5) })]).toEqual([true, false]);
    expect([ok({ nextChecks: texts(4) }), ok({ nextChecks: texts(5) })]).toEqual([true, false]);
    expect([ok({ title: 'x'.repeat(120) }), ok({ title: 'x'.repeat(121) })]).toEqual([true, false]);
    expect([ok({ summary: 'x'.repeat(500) }), ok({ summary: 'x'.repeat(501) })]).toEqual([true, false]);
  });

  test('v3 prompt files are kept unchanged for earlier records', () => {
    expect(readFileSync(resolve(root, 'prompts/finding-analysis/v3/system.txt'), 'utf8')).not.toMatch(/at most 6 observations/);
  });

  test('v2 prompt files are kept unchanged for earlier records', () => {
    expect(readFileSync(resolve(root, 'prompts/finding-analysis/v2/system.txt'), 'utf8')).not.toMatch(/short labels/);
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
