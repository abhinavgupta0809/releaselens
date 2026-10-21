import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FlowSchema, type CreateRunInput, type Run } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { flowHash } from '@releaselens/runner';
import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { FileRunRepository } from '../src/adapters/file-run-repository';
import { LocalArtifactStore } from '../src/adapters/local-artifact-store';
import { deterministicExplainer, type Explainer } from '../src/explainer';
import { createFixtureClient, type FixtureClient } from '../src/fixture-client';
import { createRunJob, initialPairs } from '../src/run-job';

const root = resolve(import.meta.dirname, '../../..');
const flow = FlowSchema.parse(JSON.parse(readFileSync(resolve(root, 'fixtures/flows/checkout-v1.json'), 'utf8')));
const values = JSON.parse(readFileSync(resolve(root, 'fixtures/data/checkout-standard-v1.json'), 'utf8'));

const baselineStore = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidateStore = buildStoreServer({ role: 'candidate', initialBuild: 'cand-01' });
let origins: { baseline: string; candidate: string };

beforeAll(async () => {
  origins = {
    baseline: await baselineStore.listen({ host: '127.0.0.1', port: 0 }),
    candidate: await candidateStore.listen({ host: '127.0.0.1', port: 0 }),
  };
});
afterAll(async () => {
  await baselineStore.close();
  await candidateStore.close();
});

async function unusedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  await new Promise((done) => server.close(done));
  return port;
}

type Overrides = { fixtures?: FixtureClient; candidateOrigin?: string; signal?: AbortSignal; onRepo?: (repo: FileRunRepository, id: string) => void; explain?: Explainer };

async function runToEnd(input: Omit<CreateRunInput, 'flowId'>, o: Overrides = {}): Promise<Run> {
  const dir = mkdtempSync(join(tmpdir(), 'rl-job-'));
  const repo = new FileRunRepository(dir);
  const run = await repo.create({
    request: { ...input, flowId: 'checkout-v1', flowHash: flowHash(flow) },
    pairs: initialPairs(input.profiles),
  });
  const job = createRunJob({
    repo,
    artifacts: new LocalArtifactStore(dir),
    fixtures: o.fixtures ?? createFixtureClient(),
    explain: o.explain ?? deterministicExplainer,
    launchBrowser: () => chromium.launch(),
    origins: { baseline: origins.baseline, candidate: o.candidateOrigin ?? origins.candidate },
    flow,
    values,
    timeouts: { actionMs: 2_000, navigationMs: 5_000 },
  });
  o.onRepo?.(repo, run.id);
  await job(run.id, o.signal ?? new AbortController().signal);
  return (await repo.get(run.id))!;
}

const observationIds = (run: Run) =>
  run.pairs.flatMap((p) => [p.baseline, p.candidate]).flatMap((a) => (a ? a.steps.map((s) => `obs:${a.id}:${s.stepId}`) : []));

describe('run job against real stores and Chromium', () => {
  test('cand-02 standard: observed regression with deterministic explanation citing real evidence', async () => {
    const run = await runToEnd({ candidateBuild: 'cand-02', profiles: ['standard'] });
    expect(run).toMatchObject({ status: 'completed', stage: 'finished', progress: { completedExecutions: 2, totalExecutions: 2 }, error: null });
    expect(run.pairs[0]!.comparison).toBe('observed_regression');
    expect(run.pairs[0]!.candidate).toMatchObject({ observedBuildBefore: 'cand-02', observedBuildAfter: 'cand-02' });
    expect(run.findings).toHaveLength(1);
    const f = run.findings[0]!;
    expect(f).toMatchObject({ stepId: 'submit', comparison: 'observed_regression', explanation: { provenance: 'deterministic', status: 'unavailable', unavailableReason: 'not_configured' } });
    expect(f.explanation.summary).toContain('submit');
    const known = new Set([...run.artifacts.map((a) => a.id), ...observationIds(run)]);
    expect(f.evidenceIds.length).toBeGreaterThan(0);
    expect(f.evidenceIds.every((id) => known.has(id))).toBe(true);
    const cited = [...f.explanation.summary!.matchAll(/\[([^\]]+)\]/g)].flatMap((m) => m[1]!.split(/,\s*/));
    expect(cited.length).toBeGreaterThan(0);
    expect(cited.every((id) => known.has(id))).toBe(true);
  });

  test('cand-01 benign: completed, no findings', async () => {
    const run = await runToEnd({ candidateBuild: 'cand-01', profiles: ['standard'] });
    expect(run.status).toBe('completed');
    expect(run.pairs[0]!.comparison).toBe('no_detected_regression');
    expect(run.findings).toEqual([]);
  });

  test('cand-03: standard clean, reflow320 regression labelled as emulation', async () => {
    const run = await runToEnd({ candidateBuild: 'cand-03', profiles: ['standard', 'reflow320'] });
    expect(run.pairs.map((p) => p.comparison)).toEqual(['no_detected_regression', 'observed_regression']);
    expect(run.pairs[1]!.verification).toBe('emulated_reflow');
    expect(run.pairs[1]!.label).toContain('not native browser zoom');
    expect(run.findings.map((f) => f.profileId)).toEqual(['reflow320']);
  });

  test('zoom400 requested: unsupported pair, never executed, run partial', async () => {
    const run = await runToEnd({ candidateBuild: 'cand-01', profiles: ['standard', 'zoom400'] });
    const zoom = run.pairs.find((p) => p.profileId === 'zoom400')!;
    expect(zoom).toMatchObject({ verification: 'unsupported', baseline: null, candidate: null, comparison: null });
    expect(run.progress.totalExecutions).toBe(2);
    expect(run.status).toBe('partial');
  });

  test('candidate store down: inconclusive, no regression finding, run partial', async () => {
    const run = await runToEnd({ candidateBuild: 'cand-02', profiles: ['standard'] }, { candidateOrigin: `http://127.0.0.1:${await unusedPort()}` });
    expect(run.pairs[0]!.candidate).toMatchObject({ status: 'infrastructure_error', outcome: 'inconclusive' });
    expect(run.pairs[0]).toMatchObject({ comparison: 'inconclusive', comparisonNote: 'infrastructure' });
    expect(run.findings).toEqual([]);
    expect(run.status).toBe('partial');
  });

  test('candidate build flips during execution: inconclusive deployment_changed', async () => {
    const real = createFixtureClient();
    let candidateReads = 0;
    const flipping: FixtureClient = {
      ...real,
      getBuild: async (origin) => {
        if (origin !== origins.candidate) return real.getBuild(origin);
        candidateReads += 1;
        return candidateReads === 1 ? real.getBuild(origin) : 'cand-01';
      },
    };
    const run = await runToEnd({ candidateBuild: 'cand-02', profiles: ['standard'] }, { fixtures: flipping });
    expect(run.pairs[0]).toMatchObject({ comparison: 'inconclusive', comparisonNote: 'deployment_changed' });
    expect(run.findings).toEqual([]);
  });

  test('cancel mid-run keeps completed baseline evidence and marks run cancelled', async () => {
    const controller = new AbortController();
    const run = await runToEnd({ candidateBuild: 'cand-02', profiles: ['standard'] }, {
      signal: controller.signal,
      onRepo: (repo, id) => {
        const timer = setInterval(async () => {
          const current = await repo.get(id);
          if (current && current.progress.completedExecutions >= 1) {
            clearInterval(timer);
            controller.abort();
          }
        }, 50);
      },
    });
    expect(run.status).toBe('cancelled');
    expect(run.pairs[0]!.baseline).toMatchObject({ status: 'finished', outcome: 'completed' });
    expect(run.artifacts.some((a) => a.side === 'baseline')).toBe(true);
    expect(run.findings).toEqual([]);
  });

  test('cancel during analysis stops the model call and marks the run cancelled, keeping the comparison', async () => {
    const controller = new AbortController();
    let sawAbort = false;
    const slowExplainer: Explainer = async (input) => {
      controller.abort(); // the user cancels while the explanation is being prepared
      await new Promise((resolve) => setTimeout(resolve, 50));
      sawAbort = input.signal?.aborted === true;
      return deterministicExplainer(input);
    };
    const run = await runToEnd({ candidateBuild: 'cand-02', profiles: ['standard'] }, { signal: controller.signal, explain: slowExplainer });
    expect(sawAbort).toBe(true);
    expect(run.status).toBe('cancelled');
    expect(run.pairs[0]!.comparison).toBe('observed_regression');
    expect(run.findings[0]!.explanation).toMatchObject({ provenance: 'unavailable', unavailableReason: 'cancelled' });
  });
});
