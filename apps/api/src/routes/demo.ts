import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { apiError, type ServerDeps } from '../server';

const ACTIVE = ['queued', 'waiting_for_deployment', 'running', 'cancelling'];
const Input = z.strictObject({ results: z.boolean() });

export function registerDemoRoutes(app: FastifyInstance, deps: ServerDeps): void {
  app.post('/api/v1/demo/reset', async (req, reply) => {
    const input = Input.safeParse(req.body);
    if (!input.success) return reply.code(400).send(apiError('validation_error', 'Say whether to clear past results: { "results": true } or { "results": false }.'));
    if ((await deps.repo.list()).some((r) => ACTIVE.includes(r.status))) {
      return reply.code(409).send(apiError('run_in_progress', 'A test is running. Wait for it to finish or cancel it, then reset.'));
    }
    return deps.resetDemo!(input.data);
  });
}
