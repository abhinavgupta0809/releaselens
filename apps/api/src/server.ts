import type { Flow } from '@releaselens/contracts';
import Fastify, { type FastifyInstance } from 'fastify';
import type { ApiConfig } from './config';
import type { FixtureClient } from './fixture-client';
import type { LoadValues } from './fixture-values';
import type { ArtifactStore, JobDispatcher, RunRepository } from './ports';
import type { DemoFlows } from './run-job';
import type { ResolveHost } from './target-urls';
import type { DemoReset } from './demo-reset';
import { registerDemoRoutes } from './routes/demo';
import { registerArtifactRoutes } from './routes/artifacts';
import { registerHealthRoutes } from './routes/health';
import { registerOptionsRoutes } from './routes/options';
import { registerReviewRoutes } from './routes/reviews';
import { registerRunRoutes } from './routes/runs';
import { registerTestCaseRoutes } from './routes/test-cases';
import type { TestCaseRepository } from './test-case-ports';

export type ServerDeps = {
  repo: RunRepository;
  artifacts: ArtifactStore;
  dispatcher: JobDispatcher;
  fixtures: FixtureClient;
  config: ApiConfig;
  flow: Flow;
  /** The other prepared demo flows (decision 0012). */
  demoFlows?: DemoFlows;
  /** Fixture values for custom flows; used only to check that every typed value exists. */
  loadValues?: LoadValues;
  /** DNS resolution for allowlisted hosts; tests substitute it. */
  resolveHost?: ResolveHost;
  /** Test case library (P2-01); its routes are registered only when it is supplied. */
  testCases?: TestCaseRepository;
  /** The Reset demo button; its route is registered only when it is supplied. */
  resetDemo?: DemoReset;
};

export const apiError = (code: string, message: string) => ({ error: { code, message } });

export function buildServer(deps: ServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });

  app.setErrorHandler((err: { statusCode?: number; message: string }, _req, reply) => {
    const status = err.statusCode && err.statusCode < 500 ? err.statusCode : 500;
    if (status === 500) console.error(err);
    return reply.code(status).send(apiError(status === 500 ? 'internal_error' : 'bad_request', status === 500 ? 'Internal error.' : err.message));
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send(apiError('not_found', 'Not found.')));

  registerOptionsRoutes(app, deps);
  registerRunRoutes(app, deps);
  registerArtifactRoutes(app, deps);
  registerReviewRoutes(app, deps);
  registerHealthRoutes(app, deps);
  if (deps.resetDemo) registerDemoRoutes(app, deps);
  if (deps.testCases) registerTestCaseRoutes(app, deps.testCases);
  return app;
}
