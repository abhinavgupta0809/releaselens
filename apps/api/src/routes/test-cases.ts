import { checkDraft, type DraftProblem } from '@releaselens/contracts';
import type { FastifyInstance } from 'fastify';
import { apiError } from '../server';
import { TestCaseError, type TestCaseRepository } from '../test-case-ports';

// The envelope is checked by hand so the draft itself gets plain-English problems from checkDraft.
const envelope = (body: unknown, keys: string[]): Record<string, unknown> | null => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const actual = Object.keys(record);
  return actual.length === keys.length && keys.every((k) => k in record) ? record : null;
};

const STATUS: Record<TestCaseError['code'], number> = { not_found: 404, read_only: 409, version_conflict: 409 };

const invalid = (problems: DraftProblem[]) => ({
  error: { code: 'validation_error', message: problems.map((p) => p.message).join(' '), problems },
});

export function registerTestCaseRoutes(app: FastifyInstance, testCases: TestCaseRepository) {
  app.get('/api/v1/test-cases', async () => ({ testCases: await testCases.list() }));

  app.get<{ Params: { id: string } }>('/api/v1/test-cases/:id', async (req, reply) => {
    const view = await testCases.get(req.params.id);
    if (!view) return reply.code(404).send(apiError('not_found', 'Test case not found.'));
    return view;
  });

  app.get<{ Params: { id: string; version: string } }>('/api/v1/test-cases/:id/versions/:version', async (req, reply) => {
    const n = Number(req.params.version);
    const version = Number.isInteger(n) && n >= 1 ? await testCases.getVersion(req.params.id, n) : null;
    if (!version) return reply.code(404).send(apiError('not_found', 'Test case version not found.'));
    return version;
  });

  app.post('/api/v1/test-cases', async (req, reply) => {
    const body = envelope(req.body, ['draft']);
    if (!body) return reply.code(400).send(apiError('validation_error', 'Send the test case as { "draft": { ... } } with nothing else.'));
    const checked = checkDraft(body.draft);
    if (!checked.ok) return reply.code(400).send(invalid(checked.problems));
    return reply.code(201).send(await testCases.create(checked.draft));
  });

  app.post<{ Params: { id: string } }>('/api/v1/test-cases/:id/versions', async (req, reply) => {
    const body = envelope(req.body, ['basedOnVersion', 'draft']);
    const basedOn = body?.basedOnVersion;
    if (!body || typeof basedOn !== 'number' || !Number.isInteger(basedOn) || basedOn < 1) {
      return reply.code(400).send(apiError('validation_error', 'Send { "basedOnVersion": <the version you edited>, "draft": { ... } } with nothing else.'));
    }
    const checked = checkDraft(body.draft);
    if (!checked.ok) return reply.code(400).send(invalid(checked.problems));
    try {
      return reply.code(201).send(await testCases.saveVersion(req.params.id, basedOn, checked.draft));
    } catch (e) {
      if (e instanceof TestCaseError) return reply.code(STATUS[e.code]).send(apiError(e.code, e.message));
      throw e;
    }
  });
}
