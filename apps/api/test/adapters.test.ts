import { randomUUID } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutionAttempt, ProfilePair, Run } from '@releaselens/contracts';
import { beforeEach, describe, expect, test } from 'vitest';
import { FileRunRepository, UnsupportedManifestVersion } from '../src/adapters/file-run-repository';
import { InProcessDispatcher } from '../src/adapters/in-process-dispatcher';
import { LocalArtifactStore } from '../src/adapters/local-artifact-store';
import type { CreateRun } from '../src/ports';

const request: Run['request'] = { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard'], flowHash: 'h' };
const pair = (overrides: Partial<ProfilePair> = {}): ProfilePair => ({
  profileId: 'standard', verification: 'verified', label: 'Standard', baseline: null, candidate: null,
  comparison: null, comparisonNote: null, ...overrides,
});
const attempt = (overrides: Partial<ExecutionAttempt>): ExecutionAttempt => ({
  id: randomUUID(), side: 'baseline', buildId: 'baseline', origin: 'http://127.0.0.1:4100', status: 'finished',
  outcome: 'completed', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), fixtureSessionId: 's',
  observedBuildBefore: 'baseline', observedBuildAfter: 'baseline', measurements: null,
  steps: [
    { stepId: 'open', stepType: 'navigate', status: 'passed', startedAt: null, durationMs: 1, url: null, failure: null, targetFacts: null, artifactIds: [] },
    { stepId: 'success', stepType: 'assertVisible', status: 'not_executed', startedAt: null, durationMs: null, url: null, failure: null, targetFacts: null, artifactIds: [] },
  ],
  error: null, ...overrides,
});
const createInput = (): CreateRun => ({ request, pairs: [pair()] });

// A minimal valid PNG header (IHDR 4x3) followed by filler bytes.
const fakePng = () => {
  const png = Buffer.alloc(40);
  png.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
  png.writeUInt32BE(4, 16);
  png.writeUInt32BE(3, 20);
  return png;
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rl-adapters-'));
});

describe('FileRunRepository', () => {
  test('create/get round-trips and survives a new repository instance', async () => {
    const repo = new FileRunRepository(dir);
    const run = await repo.create(createInput());
    expect(run).toMatchObject({ status: 'queued', stage: 'queued', source: 'live', schemaVersion: 1, progress: { completedExecutions: 0, totalExecutions: 2 } });
    expect(await new FileRunRepository(dir).get(run.id)).toEqual(run);
    expect(await repo.get('run_missing')).toBeNull();
  });

  test('50 concurrent updates are serialized and leave no .tmp files', async () => {
    const repo = new FileRunRepository(dir);
    const { id } = await repo.create(createInput());
    await Promise.all(Array.from({ length: 50 }, () =>
      repo.update(id, (r) => ({ ...r, progress: { ...r.progress, completedExecutions: r.progress.completedExecutions + 1 } }))));
    expect((await new FileRunRepository(dir).get(id))!.progress.completedExecutions).toBe(50);
    expect(readdirSync(join(dir, 'runs', id)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  test('list returns newest first', async () => {
    const repo = new FileRunRepository(dir);
    const a = await repo.create(createInput());
    await new Promise((r) => setTimeout(r, 5));
    const b = await repo.create(createInput());
    expect((await repo.list()).map((r) => r.id)).toEqual([b.id, a.id]);
  });

  test('reviews append with increasing revisions and persist across restart', async () => {
    const repo = new FileRunRepository(dir);
    const { id } = await repo.create(createInput());
    await repo.appendReview(id, 'f1', { disposition: 'needs_investigation', action: 'investigate', note: '' });
    const r2 = await repo.appendReview(id, 'f1', { disposition: 'confirmed_regression', action: 'fix_before_release', note: '<img src=x onerror=alert(1)>' });
    expect(r2).toMatchObject({ revision: 2, findingId: 'f1', runId: id });
    const reopened = new FileRunRepository(dir);
    const reviews = await reopened.listReviews(id);
    expect(reviews.map((r) => r.revision)).toEqual([1, 2]);
    expect(reviews[1]!.note).toBe('<img src=x onerror=alert(1)>');
  });

  test('findRunIdByFindingId works after restart', async () => {
    const repo = new FileRunRepository(dir);
    const { id } = await repo.create(createInput());
    await repo.update(id, (r) => ({
      ...r,
      findings: [{
        id: 'fnd_1', profileId: 'standard', stepId: 'submit', comparison: 'observed_regression', evidenceIds: [],
        explanation: { provenance: 'deterministic', status: 'unavailable', summary: 's', analysis: null, model: null, promptVersion: null, unavailableReason: 'not_configured', validationErrors: [], createdAt: r.createdAt },
      }],
    }));
    expect(await new FileRunRepository(dir).findRunIdByFindingId('fnd_1')).toBe(id);
    expect(await repo.findRunIdByFindingId('fnd_nope')).toBeNull();
  });

  test('recoverInterrupted marks running runs failed/interrupted and leaves completed runs alone', async () => {
    const repo = new FileRunRepository(dir);
    const running = await repo.create(createInput());
    await repo.update(running.id, (r) => ({
      ...r, status: 'running', stage: 'executing',
      pairs: [pair({ baseline: attempt({}), candidate: attempt({ side: 'candidate', buildId: 'cand-02', status: 'running', outcome: 'not_executed', finishedAt: null }) })],
    }));
    const done = await repo.create(createInput());
    await repo.update(done.id, (r) => ({ ...r, status: 'completed', stage: 'finished' }));

    const restarted = new FileRunRepository(dir);
    expect(await restarted.recoverInterrupted()).toEqual([running.id]);
    const recovered = (await restarted.get(running.id))!;
    expect(recovered).toMatchObject({ status: 'failed', stage: 'finished', error: { code: 'interrupted' } });
    expect(recovered.pairs[0]!.candidate).toMatchObject({ status: 'infrastructure_error', outcome: 'inconclusive', error: { code: 'interrupted' } });
    expect(recovered.pairs[0]!.baseline).toMatchObject({ status: 'finished', outcome: 'completed' });
    expect((await restarted.get(done.id))!.status).toBe('completed');
  });

  test('recoverInterrupted resolves pending explanations instead of leaving them pending forever', async () => {
    const repo = new FileRunRepository(dir);
    const { id } = await repo.create(createInput());
    await repo.update(id, (r) => ({
      ...r, status: 'running', stage: 'analyzing',
      pairs: [pair({ baseline: attempt({}), candidate: attempt({ side: 'candidate', buildId: 'cand-02', outcome: 'blocked' }), comparison: 'observed_regression' })],
      findings: [{
        id: 'fnd_p', profileId: 'standard', stepId: 'submit', comparison: 'observed_regression', evidenceIds: [],
        explanation: { provenance: 'unavailable', status: 'pending', summary: null, analysis: null, model: null, promptVersion: null, unavailableReason: 'pending', validationErrors: [], createdAt: 't' },
      }],
    }));
    await new FileRunRepository(dir).recoverInterrupted();
    const recovered = (await new FileRunRepository(dir).get(id))!;
    expect(recovered.status).toBe('partial');
    expect(recovered.findings[0]!.explanation).toMatchObject({ provenance: 'unavailable', status: 'unavailable', unavailableReason: 'interrupted' });
  });

  test('unknown manifest schemaVersion is rejected, not silently coerced', async () => {
    const repo = new FileRunRepository(dir);
    const { id } = await repo.create(createInput());
    const path = join(dir, 'runs', id, 'manifest.json');
    writeFileSync(path, JSON.stringify({ ...JSON.parse(readFileSync(path, 'utf8')), schemaVersion: 2 }));
    await expect(new FileRunRepository(dir).get(id)).rejects.toBeInstanceOf(UnsupportedManifestVersion);
  });
});

describe('LocalArtifactStore', () => {
  test('put/get round-trips bytes and sha256, survives restart', async () => {
    const store = new LocalArtifactStore(dir);
    const png = fakePng();
    const ref = await store.put({ runId: 'run_a', side: 'candidate', stepId: 'submit', profileId: 'standard', stage: 'failure', png });
    expect(ref).toMatchObject({ kind: 'screenshot', width: 4, height: 3, contentType: 'image/png', runId: 'run_a', stage: 'failure' });
    expect(ref.id).toMatch(/^art_[0-9a-f-]{36}$/);
    const read = await new LocalArtifactStore(dir).get(ref.id);
    expect(read!.bytes.equals(png)).toBe(true);
    expect(read!.ref).toEqual(ref);
  });

  test('get rejects path-like and unknown IDs', async () => {
    const store = new LocalArtifactStore(dir);
    for (const bad of ['../../etc/passwd', '..%2F..%2Fetc%2Fpasswd', 'art_../x', `art_${randomUUID()}`]) {
      expect(await store.get(bad)).toBeNull();
    }
  });
});

describe('InProcessDispatcher', () => {
  const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
  };

  test('runs one job at a time in FIFO order', async () => {
    const events: string[] = [];
    const gates = { a: deferred(), b: deferred() };
    const finished = deferred();
    const dispatcher = new InProcessDispatcher(async (runId) => {
      events.push(`start ${runId}`);
      await gates[runId as 'a' | 'b'].promise;
      events.push(`end ${runId}`);
      if (runId === 'b') finished.resolve();
    });
    await dispatcher.enqueue('a');
    await dispatcher.enqueue('b');
    await new Promise((r) => setTimeout(r, 10));
    expect(events).toEqual(['start a']);
    gates.b.resolve();
    gates.a.resolve();
    await finished.promise;
    expect(events).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  test('cancel aborts the running job and dequeues a queued one', async () => {
    const started: string[] = [];
    const aborted = deferred();
    const dispatcher = new InProcessDispatcher(async (runId, signal) => {
      started.push(runId);
      await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve()));
      aborted.resolve();
    });
    await dispatcher.enqueue('a');
    await dispatcher.enqueue('b');
    await new Promise((r) => setTimeout(r, 10));
    expect(await dispatcher.cancel('b')).toBe('dequeued');
    expect(await dispatcher.cancel('a')).toBe('aborted');
    await aborted.promise;
    await new Promise((r) => setTimeout(r, 10));
    expect(started).toEqual(['a']);
    expect(await dispatcher.cancel('zzz')).toBe('not_found');
  });
});
