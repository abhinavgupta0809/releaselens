import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { assertServed, EVAL_PRICES, CONTESTANTS, JUDGE_MODEL } from '../scripts/lib/models';
import { OpenAIProvider, requestSchema } from '../scripts/lib/openai-provider';
import { scoreModel, scoreTry } from '../scripts/lib/model-score';
import { isModelOutcome, type TryRow } from '../scripts/lib/tries';

// A local stand-in for the OpenAI endpoint. It shows what this adapter sends and how it reads a reply,
// not that the live provider accepts it.
const server = Fastify({ bodyLimit: 10_000_000 });
let sent: any;
let reply: any;
server.post('/responses', async (req) => { sent = req.body; return reply; });
let baseURL = '';
beforeAll(async () => { baseURL = await server.listen({ host: '127.0.0.1', port: 0 }); });
afterAll(() => server.close());
const answer = (text: string, over: object = {}) => ({
  id: 'r', object: 'response', model: 'gpt-x', status: 'completed', incomplete_details: null, usage: { input_tokens: 10, output_tokens: 5 },
  output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text, annotations: [] }] }], ...over,
});
const request = { system: 'SYSTEM', user: 'USER', images: [{ id: 'S1', png: Buffer.from('png') }], codeContext: false, signal: new AbortController().signal };
const provider = () => new OpenAIProvider('sk-test', 'gpt-x', { baseURL, timeoutMs: 5_000, effort: 'medium' });

describe('OpenAIProvider', () => {
  test('sends the same prompt, labelled images and a strict schema; nothing is stored', async () => {
    reply = answer('{"a":1}');
    expect(await provider().analyze(request)).toEqual({ raw: { a: 1 }, usage: { inputTokens: 10, outputTokens: 5 }, servedModel: 'gpt-x' });
    expect(sent).toMatchObject({ model: 'gpt-x', instructions: 'SYSTEM', store: false, reasoning: { effort: 'medium' } });
    expect(sent.input[0].content.map((c: any) => c.type)).toEqual(['input_text', 'input_image', 'input_text']);
    expect(sent.input[0].content[0].text).toContain('S1');
    expect(sent.input[0].content[1].image_url).toBe(`data:image/png;base64,${Buffer.from('png').toString('base64')}`);
    expect(sent.text.format).toMatchObject({ type: 'json_schema', strict: true });
  });

  test('every object in the schema is closed and fully required, and the cause can only be null', () => {
    const schema = requestSchema(false);
    const walk = (n: any) => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object') return;
      if (n.type === 'object') {
        expect(n.additionalProperties).toBe(false);
        expect([...n.required].sort()).toEqual(Object.keys(n.properties).sort());
      }
      Object.values(n).forEach(walk);
    };
    walk(schema);
    expect(JSON.stringify(schema)).not.toMatch(/maxLength|minLength|\$schema/);
    expect((schema as any).properties.findings.items.properties.suggestedCause).toEqual({ type: 'null' });
    expect((schema as any).properties.findings.items.properties.observations.maxItems).toBe(6);
  });

  test('refused and cut-off answers are errors that carry their usage; unparseable text is kept for the validator', async () => {
    reply = answer('', { output: [{ type: 'message', role: 'assistant', content: [{ type: 'refusal', refusal: 'no' }] }] });
    await expect(provider().analyze(request)).rejects.toMatchObject({ message: expect.stringContaining('refusal'), usage: { inputTokens: 10, outputTokens: 5 } });
    reply = answer('{"a"', { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } });
    await expect(provider().analyze(request)).rejects.toThrow(/truncated/);
    reply = answer('not json');
    expect((await provider().analyze(request)).raw).toBe('not json');
  });
});

describe('who answered, and what counts as the model’s own failure', () => {
  const served = (servedModel?: string) => assertServed({ model: 'm-1', analyze: async () => ({ raw: {}, usage: null, servedModel }) }).analyze(request);
  test('another model answering fails the call', async () => {
    await expect(served('m-2')).rejects.toThrow(/Served by m-2/);
    await expect(served()).rejects.toThrow(/unnamed/);
    expect((await served('m-1-2026-10-01')).servedModel).toBe('m-1-2026-10-01');
  });
  test('a refusal or truncation is scored; timeouts and rate limits are not', () => {
    expect(isModelOutcome(null)).toBe(true);
    expect(isModelOutcome('The model declined the request (refusal).')).toBe(true);
    expect(isModelOutcome('The model output was truncated at max_tokens.')).toBe(true);
    expect(isModelOutcome('Anthropic API error 429: slow down')).toBe(false);
    expect(isModelOutcome('The operation was aborted due to timeout')).toBe(false);
  });
  test('every model used has a price, so the spend guard can hold', () => {
    for (const m of [...CONTESTANTS.map((c) => c.model), JUDGE_MODEL]) expect(EVAL_PRICES.models[m], m).toBeDefined();
    expect(CONTESTANTS.map((c) => c.model)).not.toContain(JUDGE_MODEL);
  });
});

describe('scoring', () => {
  const gold = { expected: new Map([['cand-08:small_screen', { category: 'task_blocker', impact: 'blocked' }], ['cand-11:pointer_cancel', { category: 'accessibility_change', impact: 'degraded' }]]), labelStatus: 'draft' };
  const row = (over: Partial<TryRow>): TryRow => ({
    buildId: 'cand-08', profileId: 'small_screen', caseId: 'a', repeat: 1, model: 'm', status: 'valid', validationErrors: [], errorKind: null,
    proposedCategory: 'task_blocker', proposedImpact: 'blocked', impactEvidenceCount: 1, estUsd: 0.01, elapsedMs: 1_000, ...over,
  } as TryRow);

  test('a try passes only when accepted, category and impact match, and the impact cites evidence', () => {
    expect(scoreTry(row({}), gold, false).pass.primary).toBe(true);
    for (const bad of [{ status: 'invalid' as const }, { proposedCategory: 'visual_change' }, { proposedImpact: 'unclear' }, { impactEvidenceCount: 0 }]) {
      expect(scoreTry(row(bad), gold, false).pass.primary, JSON.stringify(bad)).toBe(false);
    }
  });
  test('null baseline: an empty answer passes under no rule', () => {
    const empty = scoreTry(row({ status: 'invalid', proposedCategory: null, proposedImpact: null, impactEvidenceCount: null }), gold, false);
    expect(Object.values(empty.pass)).toEqual([false, false, false, false]);
  });
  test('lenient impact applies only to the two slip-off builds', () => {
    const slip = { buildId: 'cand-11', profileId: 'pointer_cancel' as const, proposedCategory: 'task_blocker', proposedImpact: 'blocked' };
    expect(scoreTry(row(slip), gold, false).pass).toEqual({ primary: false, lenient_impact: true, ignore_length: false, post_hoc_uncertainty: false });
    expect(scoreTry(row({ proposedImpact: 'unclear' }), gold, false).pass.lenient_impact).toBe(false);
  });
  test('the post-hoc rule forgives only the uncertainty rule, never another rejection or a wrong label', () => {
    const r = (errors: string[], over: Partial<TryRow> = {}) => scoreTry(row({ status: 'invalid', validationErrors: errors, ...over }), gold, false).pass;
    expect(r(['claim: code_cause in uncertainties'])).toMatchObject({ primary: false, post_hoc_uncertainty: true });
    expect(r(['claim: code_cause in uncertainties', 'claim: code_cause in summary']).post_hoc_uncertainty).toBe(false);
    expect(r(['claim: code_cause in uncertainties'], { proposedImpact: 'unclear' }).post_hoc_uncertainty).toBe(false);
  });
  test('a case with a missing try is incomplete and left out of every mean', () => {
    const rows = [1, 2, 3, 4, 5].map((repeat) => row({ repeat, status: repeat === 1 ? 'invalid' : 'valid' })).concat([row({ caseId: 'b', repeat: 1 })]);
    const s = scoreModel('m', rows, gold, ['a', 'b'], 5, () => false);
    expect(s.incompleteCases).toEqual(['b']);
    expect(s.cases).toBe(1);
    expect(s.rules.primary!.passRate.mean).toBeCloseTo(0.8, 12);
    expect(s.rules.primary!.passAt[5]!.mean).toBe(1);
    expect(s.rules.primary!.passHat[5]!.mean).toBe(0);
  });
});
