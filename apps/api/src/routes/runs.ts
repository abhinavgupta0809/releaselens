import { CreateRunInputSchema, type Review, type Run, type RunView } from '@releaselens/contracts';
import { flowHash } from '@releaselens/runner';
import type { FastifyInstance } from 'fastify';
import { initialPairs } from '../run-job';
import { apiError, type ServerDeps } from '../server';

const TERMINAL = new Set<Run['status']>(['completed', 'partial', 'failed', 'cancelled']);

const latestPerFinding = (reviews: Review[]): Review[] => {
  const latest = new Map<string, Review>();
  for (const r of reviews) if ((latest.get(r.findingId)?.revision ?? 0) < r.revision) latest.set(r.findingId, r);
  return [...latest.values()];
};

export function registerRunRoutes(app: FastifyInstance, { repo, dispatcher, flow }: ServerDeps) {
  app.post('/api/v1/projects/demo/runs', async (req, reply) => {
    const parsed = CreateRunInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send(apiError('validation_error', parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')));
    }
    const run = await repo.create({
      request: { ...parsed.data, flowHash: flowHash(flow) },
      pairs: initialPairs(parsed.data.profiles),
    });
    await dispatcher.enqueue(run.id);
    return reply.code(202).send({ runId: run.id });
  });

  app.get('/api/v1/runs', async () => ({ runs: (await repo.list()).slice(0, 20) }));

  app.get<{ Params: { id: string } }>('/api/v1/runs/:id', async (req, reply) => {
    const run = await repo.get(req.params.id);
    if (!run) return reply.code(404).send(apiError('not_found', 'Run not found.'));
    const view: RunView = { run, reviews: latestPerFinding(await repo.listReviews(run.id)) };
    return view;
  });

  app.post<{ Params: { id: string } }>('/api/v1/runs/:id/cancel', async (req, reply) => {
    const run = await repo.get(req.params.id);
    if (!run) return reply.code(404).send(apiError('not_found', 'Run not found.'));
    if (TERMINAL.has(run.status)) return reply.code(409).send(apiError('not_cancellable', `Run is already ${run.status}.`));
    if (run.status !== 'queued') await repo.update(run.id, (r) => ({ ...r, status: 'cancelling' }));
    const result = await dispatcher.cancel(run.id);
    if (result === 'dequeued') await repo.update(run.id, (r) => ({ ...r, status: 'cancelled', stage: 'finished' }));
    return reply.code(202).send({ runId: run.id, result });
  });
}
