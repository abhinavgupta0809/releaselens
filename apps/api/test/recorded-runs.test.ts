import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CreateRun } from '../src/ports';
import { expect, test } from 'vitest';
import { FileRunRepository } from '../src/adapters/file-run-repository';
import { LocalArtifactStore } from '../src/adapters/local-artifact-store';
import { importRecordedRuns, toRecordedRun } from '../src/recorded-runs';

const fakePng = () => {
  const png = Buffer.alloc(40);
  png.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
  png.writeUInt32BE(4, 16);
  png.writeUInt32BE(3, 20);
  return png;
};

async function makeLiveRun(dataDir: string) {
  const repo = new FileRunRepository(dataDir);
  const input: CreateRun = { request: { candidateBuild: 'cand-02', flowId: 'checkout-v1', profiles: ['standard'], flowHash: 'h' }, pairs: [] };
  const run = await repo.create(input);
  const ref = await new LocalArtifactStore(dataDir).put({ runId: run.id, side: 'candidate', stepId: 'submit', profileId: 'standard', stage: 'failure', png: fakePng() });
  await repo.update(run.id, (r) => ({
    ...r, status: 'completed', stage: 'finished', artifacts: [ref],
    findings: [{
      id: 'fnd_rec', profileId: 'standard', stepId: 'submit', comparison: 'observed_regression', evidenceIds: [ref.id],
      explanation: { provenance: 'live_ai', status: 'complete', summary: 's', analysis: null, model: 'claude-haiku-5-5', promptVersion: 'finding-analysis/v1', unavailableReason: null, validationErrors: [], createdAt: 't' },
    }],
  }));
  await repo.appendReview(run.id, 'fnd_rec', { disposition: 'confirmed_regression', action: 'fix_before_release', note: 'live review' });
  return { runId: run.id, ref };
}

test('a saved run is labelled recorded, its live AI becomes saved AI, and live reviews are dropped', async () => {
  const live = mkdtempSync(join(tmpdir(), 'rl-live-'));
  const { runId } = await makeLiveRun(live);
  const recordedDir = mkdtempSync(join(tmpdir(), 'rl-rec-'));
  toRecordedRun(join(live, 'runs', runId), join(recordedDir, runId));
  const manifest = JSON.parse(readFileSync(join(recordedDir, runId, 'manifest.json'), 'utf8'));
  expect(manifest.source).toBe('recorded');
  expect(manifest.findings[0].explanation.provenance).toBe('saved_ai');
  expect(() => readFileSync(join(recordedDir, runId, 'reviews.jsonl'))).toThrow();
});

test('importRecordedRuns copies recorded runs once, keeps later reviews, and artifacts still verify', async () => {
  const live = mkdtempSync(join(tmpdir(), 'rl-live-'));
  const { runId, ref } = await makeLiveRun(live);
  const recordedDir = mkdtempSync(join(tmpdir(), 'rl-rec-'));
  toRecordedRun(join(live, 'runs', runId), join(recordedDir, runId));

  const data = mkdtempSync(join(tmpdir(), 'rl-data-'));
  expect(importRecordedRuns(recordedDir, data)).toEqual([runId]);
  const repo = new FileRunRepository(data);
  expect((await repo.get(runId))!.source).toBe('recorded');
  expect(await repo.listReviews(runId)).toEqual([]);
  const read = await new LocalArtifactStore(data).get(ref.id);
  expect(createHash('sha256').update(read!.bytes).digest('hex')).toBe(ref.sha256);

  await repo.appendReview(runId, 'fnd_rec', { disposition: 'false_alarm', action: 'no_action', note: 'demo' });
  expect(importRecordedRuns(recordedDir, data)).toEqual([]);
  expect((await new FileRunRepository(data).listReviews(runId)).map((r) => r.note)).toEqual(['demo']);
});

test('a recorded copy with a tampered artifact is refused', async () => {
  const live = mkdtempSync(join(tmpdir(), 'rl-live-'));
  const { runId, ref } = await makeLiveRun(live);
  const recordedDir = mkdtempSync(join(tmpdir(), 'rl-rec-'));
  toRecordedRun(join(live, 'runs', runId), join(recordedDir, runId));
  writeFileSync(join(recordedDir, runId, 'artifacts', `${ref.id}.png`), Buffer.from('tampered'));
  const data = mkdtempSync(join(tmpdir(), 'rl-data-'));
  expect(() => importRecordedRuns(recordedDir, data)).toThrow(/hash/);
});
