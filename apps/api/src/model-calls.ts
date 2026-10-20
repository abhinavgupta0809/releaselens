import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { SaveModelCall } from '@releaselens/analysis';
import { writeJsonAtomic } from './adapters/atomic';

const SAFE_ID = /^[a-z]+_[A-Za-z0-9_-]+$/;

/** Persists each model call as data/runs/<runId>/model-calls/<findingId>.json. */
export function createModelCallWriter(dataDir: string): SaveModelCall {
  return async (runId, findingId, record) => {
    if (!SAFE_ID.test(runId) || !SAFE_ID.test(findingId)) throw new Error('Refusing to write a model call for an unsafe ID');
    const dir = join(dataDir, 'runs', runId, 'model-calls');
    await mkdir(dir, { recursive: true });
    await writeJsonAtomic(join(dir, `${findingId}.json`), record);
  };
}
