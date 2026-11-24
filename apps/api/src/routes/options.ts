import { CandidateBuildIdSchema, type OptionsView, ProfileIdSchema } from '@releaselens/contracts';
import { PROFILES } from '@releaselens/runner';
import type { FastifyInstance } from 'fastify';
import type { ServerDeps } from '../server';

export function registerOptionsRoutes(app: FastifyInstance, { config }: ServerDeps) {
  app.get('/api/v1/options', (): OptionsView => ({
    builds: CandidateBuildIdSchema.options.map((id) => ({ id, label: `Candidate build ${id.slice('cand-'.length)}` })),
    profiles: ProfileIdSchema.options.map((id) => ({ id, label: PROFILES[id].label, verification: PROFILES[id].verification })),
    customTargets: { allowedHosts: config.allowedTargetHosts },
  }));
}
