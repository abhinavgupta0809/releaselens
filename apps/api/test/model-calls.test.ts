import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { createModelCallWriter } from '../src/model-calls';

test('model-call records are written under the run, keyed by finding', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rl-mc-'));
  const record = {
    model: 'm', promptVersion: 'finding-analysis/v1', system: 's', user: 'u', imageIds: [], imageSha256: [],
    raw: { findings: [] }, error: null, validation: [], usage: null, elapsedMs: 1, createdAt: 't',
  };
  await createModelCallWriter(dir)('run_abc', 'fnd_1', record);
  expect(JSON.parse(readFileSync(join(dir, 'runs', 'run_abc', 'model-calls', 'fnd_1.json'), 'utf8'))).toEqual(record);
});

test('path-like IDs are refused', async () => {
  const write = createModelCallWriter(mkdtempSync(join(tmpdir(), 'rl-mc-')));
  const record = { model: 'm', promptVersion: 'v', system: '', user: '', imageIds: [], imageSha256: [], raw: null, error: null, validation: [], usage: null, elapsedMs: 0, createdAt: 't' };
  await expect(write('../x', 'fnd_1', record)).rejects.toThrow();
  await expect(write('run_a', '../../y', record)).rejects.toThrow();
});
