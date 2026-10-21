// Saves a finished real run as a recorded run for presentation recovery.
// Usage: pnpm demo:save-run <runId>
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadConfig, REPO_ROOT } from '../apps/api/src/config';
import { toRecordedRun } from '../apps/api/src/recorded-runs';

const runId = process.argv[2];
if (!runId || !/^run_[a-z0-9_]+$/.test(runId)) throw new Error('Usage: pnpm demo:save-run <runId>');
const source = join(loadConfig(process.env).dataDir, 'runs', runId);
const target = resolve(REPO_ROOT, 'fixtures/recorded-runs', runId);
if (!existsSync(source)) throw new Error(`No run at ${source}`);
if (existsSync(target)) throw new Error(`${target} already exists`);
toRecordedRun(source, target);
console.log(`Saved ${runId} as a recorded run in fixtures/recorded-runs/${runId}. Commit it so teammates get it.`);
