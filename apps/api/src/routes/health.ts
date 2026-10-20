import type { FastifyInstance } from 'fastify';
import type { ServerDeps } from '../server';

export function registerHealthRoutes(app: FastifyInstance, { fixtures, config }: ServerDeps) {
  app.get('/health/ready', async (_req, reply) => {
    const [baseline, candidate] = await Promise.all([
      fixtures.health(config.origins.baseline),
      fixtures.health(config.origins.candidate),
    ]);
    const body = { api: 'ok', baseline: baseline.ok ? 'ok' : 'down', candidate: candidate.ok ? 'ok' : 'down' };
    return reply.code(baseline.ok && candidate.ok ? 200 : 503).send(body);
  });
}
