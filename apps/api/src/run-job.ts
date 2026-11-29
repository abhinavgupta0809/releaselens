import { randomUUID } from 'node:crypto';
import { buildEvidenceBundle, classifyPair, type Explainer, unavailableExplanation } from '@releaselens/analysis';
import type {
  ArtifactRef, DemoFlowId, ExecutionAttempt, Finding, Flow, ProfileId, ProfilePair, Run, Side,
} from '@releaselens/contracts';
import { executeFlow, PROFILES } from '@releaselens/runner';
import type { Browser } from 'playwright';
import type { ArtifactStore, JobHandler, RunRepository } from './ports';
import type { FixtureClient } from './fixture-client';
import type { LoadValues } from './fixture-values';
import { probeOrigin } from './target-urls';

export type RunJobDeps = {
  repo: RunRepository;
  artifacts: ArtifactStore;
  fixtures: FixtureClient;
  explain: Explainer;
  launchBrowser: () => Promise<Browser>;
  /** Demo-store origins, flow and values. Custom runs carry their own origins and flow. */
  origins: { baseline: string; candidate: string };
  flow: Flow;
  values: Record<string, string>;
  /** The other prepared demo flows (decision 0012); checkout-v1 falls back to `flow`/`values`. */
  demoFlows?: DemoFlows;
  /** Fixture values for custom flows; without it a custom flow can type nothing. */
  loadValues?: LoadValues;
  probeTarget?: (origin: string) => Promise<boolean>;
  timeouts?: Partial<{ navigationMs: number; actionMs: number; executionMs: number }>;
};

export type DemoFlows = Partial<Record<DemoFlowId, { flow: Flow; values: Record<string, string> }>>;

type ResolvedTarget = {
  custom: boolean;
  flow: Flow;
  values: Record<string, string>;
  sides: Record<Side, { origin: string; alsoAllow: string[] }>;
};

function resolveTarget(run: Run, deps: RunJobDeps): ResolvedTarget {
  const { request } = run;
  if (request.target === 'custom') {
    return {
      custom: true,
      flow: request.flow,
      values: deps.loadValues?.(request.flow.fixtureRef) ?? {},
      sides: { baseline: request.baseline, candidate: request.candidate },
    };
  }
  return {
    custom: false,
    ...(deps.demoFlows?.[request.flowId] ?? { flow: deps.flow, values: deps.values }),
    sides: { baseline: { origin: deps.origins.baseline, alsoAllow: [] }, candidate: { origin: deps.origins.candidate, alsoAllow: [] } },
  };
}

const now = () => new Date().toISOString();

/** One pair per requested profile; unsupported profiles are recorded, never executed. */
export function initialPairs(profiles: ProfileId[]): ProfilePair[] {
  return profiles.map((id) => ({
    profileId: id,
    verification: PROFILES[id].verification,
    label: PROFILES[id].label,
    baseline: null,
    candidate: null,
    comparison: null,
    comparisonNote: null,
  }));
}

class FixtureUnavailable extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

export function createRunJob(deps: RunJobDeps): JobHandler {
  const { repo, artifacts, fixtures } = deps;
  const probeTarget = deps.probeTarget ?? probeOrigin;

  return async (runId, signal) => {
    const queued = await repo.get(runId);
    if (!queued || queued.status !== 'queued') return;
    let run = await repo.update(runId, (r) => ({ ...r, status: 'running', stage: 'executing' }));
    const target = resolveTarget(run, deps);
    const { flow } = target;
    const { request } = run;
    let browser: Browser | null = null;

    const executeSide = async (side: Side, pair: ProfilePair): Promise<{ attempt: ExecutionAttempt; refs: ArtifactRef[] }> => {
      const { origin, alsoAllow } = target.sides[side];
      const refs: ArtifactRef[] = [];
      const attempt: ExecutionAttempt = {
        id: `att_${randomUUID()}`,
        side,
        buildId: side === 'baseline' ? 'baseline' : request.target === 'custom' ? 'custom' : request.candidateBuild,
        origin,
        status: 'running',
        outcome: 'not_executed',
        startedAt: now(),
        finishedAt: null,
        fixtureSessionId: null,
        observedBuildBefore: null,
        observedBuildAfter: null,
        measurements: null,
        steps: flow.steps.map((s) => ({
          stepId: s.id, stepType: s.type, status: 'not_executed', startedAt: null, durationMs: null, url: null,
          failure: null, targetFacts: null, artifactIds: [],
        })),
        error: null,
      };
      try {
        let session: { cookieName: string; sessionId: string } | null = null;
        if (request.target === 'custom') {
          // A custom app has no fixture control routes: no build switch, no session, no reset.
          if (!(await probeTarget(origin))) {
            throw new FixtureUnavailable('target_unavailable', `The ${side} app at ${origin} did not respond.`);
          }
        } else {
          if (!(await fixtures.health(origin)).ok) {
            throw new FixtureUnavailable('fixture_unavailable', `The ${side} app at ${origin} is not reachable.`);
          }
          if (side === 'candidate') await fixtures.setBuild(origin, request.candidateBuild);
          attempt.observedBuildBefore = await fixtures.getBuild(origin);
          session = await fixtures.createSession(origin);
          attempt.fixtureSessionId = session.sessionId;
        }
        browser ??= await deps.launchBrowser();
        const result = await executeFlow({
          browser,
          flow,
          values: target.values,
          profileId: pair.profileId as Exclude<ProfileId, 'zoom400'>,
          origin,
          alsoAllow,
          session,
          signal,
          timeouts: deps.timeouts,
          capture: async ({ stepId, stage, png }) => {
            const ref = await artifacts.put({ runId, side, stepId, profileId: pair.profileId, stage, png });
            refs.push(ref);
            // Not awaited: showing progress must not slow the browser being observed.
            void repo.update(runId, (r) => ({ ...r, live: { profileId: pair.profileId, side, stepId, artifactId: ref.id, width: ref.width, height: ref.height } })).catch(() => undefined);
            return ref.id;
          },
        });
        if (!target.custom) attempt.observedBuildAfter = await fixtures.getBuild(origin);
        Object.assign(attempt, {
          status: result.status, outcome: result.outcome, steps: result.steps, measurements: result.measurements,
          error: result.error, blockedOrigins: result.blockedOrigins, finishedAt: now(),
        });
      } catch (err) {
        Object.assign(attempt, {
          status: signal.aborted ? 'cancelled' : 'infrastructure_error',
          outcome: 'inconclusive',
          finishedAt: now(),
          error: err instanceof FixtureUnavailable
            ? { code: err.code, message: err.message }
            : { code: 'fixture_error', message: err instanceof Error ? err.message : String(err) },
        });
      }
      return { attempt, refs };
    };

    try {
      for (const [index, pair] of run.pairs.entries()) {
        if (pair.verification === 'unsupported') continue;
        for (const side of ['baseline', 'candidate'] as const) {
          if (signal.aborted) break;
          const { attempt, refs } = await executeSide(side, pair);
          run = await repo.update(runId, (r) => ({
            ...r,
            artifacts: [...r.artifacts, ...refs],
            pairs: r.pairs.map((p, i) => (i === index ? { ...p, [side]: attempt } : p)),
            progress: { ...r.progress, completedExecutions: r.progress.completedExecutions + 1 },
          }));
        }
      }

      if (signal.aborted) {
        await repo.update(runId, (r) => ({ ...r, status: 'cancelled', stage: 'finished', live: null }));
        return;
      }

      // Deterministic comparison: findings come from execution records only.
      run = await repo.update(runId, (r) => {
        const findings: Finding[] = [];
        const pairs = r.pairs.map((p) => {
          if (!p.baseline || !p.candidate) return p;
          const { comparison, note } = classifyPair(p.baseline, p.candidate);
          if (comparison === 'observed_regression' || comparison === 'preexisting_failure') {
            const stepId = p.candidate.steps.find((s) => s.status === 'failed')!.stepId;
            const bundle = buildEvidenceBundle(r, p, stepId, flow.task);
            findings.push({
              id: `fnd_${randomUUID()}`,
              profileId: p.profileId,
              stepId,
              comparison,
              evidenceIds: bundle.items.map((i) => i.id),
              explanation: { ...unavailableExplanation('pending'), status: 'pending' },
            });
          }
          return { ...p, comparison, comparisonNote: note };
        });
        return { ...r, stage: 'comparing', live: null, pairs, findings };
      });

      run = await repo.update(runId, (r) => ({ ...r, stage: 'analyzing' }));
      for (const finding of run.findings) {
        if (signal.aborted) break;
        const pair = run.pairs.find((p) => p.profileId === finding.profileId)!;
        const bundle = buildEvidenceBundle(run, pair, finding.stepId, flow.task);
        let explanation;
        try {
          explanation = await deps.explain({
            run, pair, finding, bundle, signal,
            readImage: async (id) => {
              const read = await artifacts.get(id);
              if (!read) throw new Error(`Artifact ${id} is missing`);
              return read.bytes;
            },
          });
        } catch {
          explanation = unavailableExplanation('explainer_error');
        }
        if (signal.aborted) break;
        run = await repo.update(runId, (r) => ({
          ...r,
          findings: r.findings.map((f) => (f.id === finding.id ? { ...f, explanation } : f)),
        }));
      }

      // Cancelled during analysis: keep the comparison, mark unfinished explanations, never report completion.
      if (signal.aborted) {
        await repo.update(runId, (r) => ({
          ...r,
          status: 'cancelled',
          stage: 'finished',
          findings: r.findings.map((f) => (f.explanation.status === 'pending' ? { ...f, explanation: unavailableExplanation('cancelled') } : f)),
        }));
        return;
      }

      await repo.update(runId, (r) => {
        const executed = r.pairs.flatMap((p) => [p.baseline, p.candidate]).filter((a): a is ExecutionAttempt => a !== null);
        const status: Run['status'] =
          executed.length > 0 && executed.every((a) => a.status === 'infrastructure_error') ? 'failed'
            : r.pairs.some((p) => p.verification === 'unsupported' || p.comparison === 'inconclusive') ? 'partial'
              : 'completed';
        return { ...r, status, stage: 'finished' };
      });
    } catch (err) {
      await repo.update(runId, (r) => ({
        ...r,
        status: 'failed',
        stage: 'finished',
        live: null,
        error: { code: 'job_error', message: err instanceof Error ? err.message : String(err) },
      }));
    } finally {
      await (browser as Browser | null)?.close().catch(() => undefined);
    }
  };
}

