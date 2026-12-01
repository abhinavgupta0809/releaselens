// Copies the unseen runs out of the scratch folders into a results folder, with one screenshot per release. No labels.
//
//   pnpm tsx eval/scripts/unseen-collect.ts --out eval/results/2026-12-01-unseen --lock <commit>
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { REPO_ROOT } from '../../apps/api/src/config';
import { loadRun } from './lib/cases';
import { loadReleases } from './lib/unseen';

const { values } = parseArgs({ options: { out: { type: 'string' }, lock: { type: 'string' } } });
if (!values.out || !values.lock) throw new Error('--out and --lock are required');
const at = (p: string) => resolve(REPO_ROOT, p);
if (existsSync(at(`${values.out}/cells.jsonl`))) throw new Error('These results exist already, and past results are never rewritten.');
mkdirSync(at(`${values.out}/shots`), { recursive: true });
const dirs = ['shop', 'clinic', 'event'].map((a) => `.eval-data/unseen-${a}`);
const text = dirs.map((d) => readFileSync(at(`${d}/cells.jsonl`), 'utf8')).join('');
writeFileSync(at(`${values.out}/cells.jsonl`), text);
writeFileSync(at(`${values.out}/lock.json`), `${JSON.stringify({ commit: values.lock })}\n`);
const rows = text.split('\n').filter(Boolean).map((l) => JSON.parse(l) as { runId: string; release: string; app: string; repeat: number });
for (const r of loadReleases(at('eval/unseen/releases.json'))) {
  const row = rows.find((x) => x.release === r.id && x.repeat === 1)!;
  const dir = at(`.eval-data/unseen-${r.app}/runs/${row.runId}`);
  const run = loadRun(dir);
  const mine = run.artifacts.filter((a) => a.side === 'candidate' && a.profileId === 'standard');
  const pick = mine.find((a) => a.stage === 'failure') ?? mine.find((a) => a.stepId === 'submit' && a.stage === 'before') ?? mine.at(-1);
  if (pick) copyFileSync(join(dir, 'artifacts', `${pick.id}.png`), at(`${values.out}/shots/${r.id}.png`));
}
console.log(`${rows.length} runs collected`);
