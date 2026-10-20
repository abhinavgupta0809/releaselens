import type { FastifyInstance } from 'fastify';
import { apiError, type ServerDeps } from '../server';

// Artifacts are served by registered ID only; the store never resolves a
// caller-supplied path.
export function registerArtifactRoutes(app: FastifyInstance, { artifacts }: ServerDeps) {
  app.get<{ Params: { id: string } }>('/api/v1/artifacts/:id/download', async (req, reply) => {
    const found = await artifacts.get(req.params.id);
    if (!found) return reply.code(404).send(apiError('not_found', 'Artifact not found.'));
    return reply
      .header('content-type', found.ref.contentType)
      .header('cache-control', 'private, max-age=3600')
      .header('x-content-type-options', 'nosniff')
      .send(found.bytes);
  });
}
