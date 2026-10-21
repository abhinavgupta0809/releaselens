// Wiring test against a local stand-in for the Messages endpoint. It checks the
// request this adapter builds and how it reads the reply. It is NOT evidence
// that the live provider accepts the request; that needs a real key.
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { AnthropicProvider } from '../src/index';
import { analysis, response } from './fixtures';

const server = Fastify();
let lastBody: Record<string, unknown> = {};
let reply: { status: number; body: unknown } = { status: 200, body: {} };
let baseURL = '';

server.post('/v1/messages', async (req, res) => {
  lastBody = req.body as Record<string, unknown>;
  return res.code(reply.status).send(reply.body);
});

const message = (text: string, stop_reason = 'end_turn') => ({
  id: 'msg_test', type: 'message', role: 'assistant', model: 'stand-in-model',
  content: [{ type: 'text', text }], stop_reason, stop_sequence: null,
  usage: { input_tokens: 123, output_tokens: 45 },
});

beforeAll(async () => {
  baseURL = await server.listen({ host: '127.0.0.1', port: 0 });
});
afterAll(() => server.close());

const request = { system: 'SYSTEM', user: 'USER', images: [{ id: 'art_1', png: Buffer.from('png-bytes') }], codeContext: false, signal: new AbortController().signal };
const causeSchema = () => {
  const schema = (lastBody.output_config as { format: { schema: Record<string, any> } }).format.schema;
  const deref = (node: Record<string, any>) => (node.$ref ? schema.$defs[node.$ref.split('/').pop()] : node);
  return deref(deref(schema.properties.findings.items).properties.suggestedCause);
};

describe('AnthropicProvider wiring', () => {
  test('sends model, system, labelled base64 images and a JSON output format; returns parsed JSON and usage', async () => {
    reply = { status: 200, body: message(JSON.stringify(response([analysis()]))) };
    const provider = new AnthropicProvider('sk-test', 'configured-model', { baseURL });
    const out = await provider.analyze(request);

    expect(lastBody.model).toBe('configured-model');
    expect(lastBody.system).toBe('SYSTEM');
    const content = (lastBody.messages as { content: { type: string; text?: string; source?: { data: string; media_type: string } }[] }[])[0]!.content;
    const labelIndex = content.findIndex((b) => b.type === 'text' && b.text?.includes('art_1'));
    expect(content[labelIndex + 1]).toMatchObject({ type: 'image', source: { media_type: 'image/png', data: Buffer.from('png-bytes').toString('base64') } });
    expect(content.at(-1)).toMatchObject({ type: 'text', text: 'USER' });
    expect((lastBody.output_config as { format: { type: string } }).format.type).toBe('json_schema');

    expect(out.raw).toEqual(response([analysis()]));
    expect(out.usage).toEqual({ inputTokens: 123, outputTokens: 45 });
  });

  test('without code context the output schema only allows a null suggestedCause', async () => {
    reply = { status: 200, body: message(JSON.stringify(response([analysis()]))) };
    await new AnthropicProvider('sk-test', 'm', { baseURL }).analyze(request);
    expect(causeSchema()).toMatchObject({ type: 'null' });
    await new AnthropicProvider('sk-test', 'm', { baseURL }).analyze({ ...request, codeContext: true });
    expect(JSON.stringify(causeSchema())).toContain('codeEvidenceIds');
  });

  test('returns unparseable text as raw so the validator can reject it', async () => {
    reply = { status: 200, body: message('not json at all') };
    const out = await new AnthropicProvider('sk-test', 'm', { baseURL }).analyze(request);
    expect(out.raw).toBe('not json at all');
  });

  test('a refusal stop reason is an error that carries the billed usage', async () => {
    reply = { status: 200, body: message('', 'refusal') };
    await expect(new AnthropicProvider('sk-test', 'm', { baseURL }).analyze(request)).rejects.toMatchObject({
      message: expect.stringMatching(/refus/i), usage: { inputTokens: 123, outputTokens: 45 }, billable: true,
    });
  });

  test('a 400 from the API is an error marked not billable', async () => {
    reply = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'bad' } } };
    await expect(new AnthropicProvider('sk-test', 'm', { baseURL }).analyze(request)).rejects.toMatchObject({ billable: false, usage: null });
  });
});
