import { ReviewInputSchema } from '@releaselens/contracts';
import type { FastifyInstance } from 'fastify';
import { apiError, type ServerDeps } from '../server';

// Reviews are append-only revisions, separate from the model's explanation.
export function registerReviewRoutes(app: FastifyInstance, { repo }: ServerDeps) {
  app.post<{ Params: { id: string } }>('/api/v1/findings/:id/reviews', async (req, reply) => {
    const parsed = ReviewInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send(apiError('validation_error', parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ')));
    }
    const runId = await repo.findRunIdByFindingId(req.params.id);
    const run = runId ? await repo.get(runId) : null;
    if (!run || !run.findings.some((f) => f.id === req.params.id)) {
      return reply.code(404).send(apiError('not_found', 'Finding not found.'));
    }
    return reply.code(201).send(await repo.appendReview(run.id, req.params.id, parsed.data));
  });
}
