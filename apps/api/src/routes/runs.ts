import {
  type CreateCustomRunInput, CreateCustomRunInputSchema, CreateDemoRunInputSchema, type CustomRunRequest, type Review,
  flowIdOfBuild, type Run, type RunView,
} from '@releaselens/contracts';
import { flowHash } from '@releaselens/runner';
import type { FastifyInstance } from 'fastify';
import { missingValueKeys } from '../fixture-values';
import { initialPairs } from '../run-job';
import { apiError, type ServerDeps } from '../server';
import { checkTargetUrl, type TargetCheck } from '../target-urls';

const TERMINAL = new Set<Run['status']>(['completed', 'partial', 'failed', 'cancelled']);

const latestPerFinding = (reviews: Review[]): Review[] => {
  const latest = new Map<string, Review>();
  for (const r of reviews) if ((latest.get(r.findingId)?.revision ?? 0) < r.revision) latest.set(r.findingId, r);
  return [...latest.values()];
};

const describeIssues = (error: { issues: { path: PropertyKey[]; message: string }[] }) =>
  error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ');

type CustomCheck = { ok: true; request: CustomRunRequest } | { ok: false; code: string; message: string };

/** Origin safety and fixture-value checks for a custom target, before anything runs. */
async function checkCustomRequest(input: CreateCustomRunInput, deps: ServerDeps): Promise<CustomCheck> {
  const check = (url: string) => checkTargetUrl(url, deps.config.allowedTargetHosts, deps.resolveHost);
  const side = async (url: string, alsoAllow: string[]) => {
    const [main, ...extra] = await Promise.all([url, ...alsoAllow].map(check));
    return { main: main!, extra };
  };
  const [baseline, candidate] = await Promise.all([
    side(input.baselineUrl, input.baselineAlsoAllow),
    side(input.candidateUrl, input.candidateAlsoAllow),
  ]);
  const problems = [baseline.main, ...baseline.extra, candidate.main, ...candidate.extra].flatMap((c) => (c.ok ? [] : [c.message]));
  if (problems.length > 0) return { ok: false, code: 'target_not_allowed', message: problems.join(' ') };

  const missing = missingValueKeys(input.flow, deps.loadValues?.(input.flow.fixtureRef) ?? null);
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'fixture_values_missing',
      message: `The flow types values that are not defined: ${missing.join(', ')}. Add them to fixtures/data/${input.flow.fixtureRef}.local.json (or ${input.flow.fixtureRef}.json).`,
    };
  }

  const accepted = (checks: TargetCheck[]) => checks.flatMap((c) => (c.ok ? [c.origin] : []));
  const origins = (s: typeof baseline) => ({ origin: accepted([s.main])[0]!, alsoAllow: [...new Set(accepted(s.extra))] });
  return {
    ok: true,
    request: {
      target: 'custom',
      baseline: origins(baseline),
      candidate: origins(candidate),
      flow: input.flow,
      profiles: input.profiles,
      flowHash: flowHash(input.flow),
    },
  };
}

export function registerRunRoutes(app: FastifyInstance, deps: ServerDeps) {
  const { repo, dispatcher, flow } = deps;

  app.post('/api/v1/projects/demo/runs', async (req, reply) => {
    let request: Run['request'];
    if ((req.body as { target?: unknown } | null)?.target === 'custom') {
      const parsed = CreateCustomRunInputSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send(apiError('validation_error', describeIssues(parsed.error)));
      const checked = await checkCustomRequest(parsed.data, deps);
      if (!checked.ok) return reply.code(400).send(apiError(checked.code, checked.message));
      request = checked.request;
    } else {
      const parsed = CreateDemoRunInputSchema.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send(apiError('validation_error', describeIssues(parsed.error)));
      const needed = flowIdOfBuild(parsed.data.candidateBuild);
      if (parsed.data.flowId !== needed) {
        return reply.code(400).send(apiError('build_flow_mismatch', `${parsed.data.candidateBuild} runs with the ${needed} flow, not ${parsed.data.flowId}.`));
      }
      request = { ...parsed.data, flowHash: flowHash(deps.demoFlows?.[needed]?.flow ?? flow) };
    }
    const run = await repo.create({ request, pairs: initialPairs(request.profiles) });
    await dispatcher.enqueue(run.id);
    return reply.code(202).send({ runId: run.id });
  });

  // Newest first. The new-comparison page shows the latest 20; the runs history page asks for all (?all=1). Read-only.
  app.get<{ Querystring: { all?: string } }>('/api/v1/runs', async (req) => {
    const runs = await repo.list();
    return { runs: req.query.all === '1' ? runs : runs.slice(0, 20) };
  });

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
