import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Run, RunSchema } from '@releaselens/contracts';
import { migrateManifest } from './adapters/file-run-repository';

/**
 * Turns a real, finished run directory into a recorded copy for presentation
 * recovery: marked `source: 'recorded'`, live AI output relabelled as saved AI
 * output, and live reviews dropped. The evidence itself is copied unchanged.
 */
export function toRecordedRun(runDir: string, targetDir: string): void {
  const run = migrateManifest(JSON.parse(readFileSync(join(runDir, 'manifest.json'), 'utf8')));
  if (run.stage !== 'finished') throw new Error(`Run ${run.id} has not finished; only finished real runs can be recorded.`);
  cpSync(runDir, targetDir, { recursive: true });
  rmSync(join(targetDir, 'reviews.jsonl'), { force: true });
  const recorded: Run = {
    ...run,
    source: 'recorded',
    findings: run.findings.map((f) => ({
      ...f,
      explanation: f.explanation.provenance === 'live_ai' ? { ...f.explanation, provenance: 'saved_ai' } : f.explanation,
    })),
  };
  writeFileSync(join(targetDir, 'manifest.json'), `${JSON.stringify(RunSchema.parse(recorded), null, 2)}\n`);
}

/**
 * Copies recorded runs into the data directory if they are not there yet.
 * Each artifact is checked against the hash in the manifest first. Existing
 * runs (and any reviews saved on them) are never overwritten.
 */
export function importRecordedRuns(recordedDir: string, dataDir: string): string[] {
  if (!existsSync(recordedDir)) return [];
  const imported: string[] = [];
  for (const id of readdirSync(recordedDir)) {
    const source = join(recordedDir, id);
    if (!existsSync(join(source, 'manifest.json'))) continue;
    const target = join(dataDir, 'runs', id);
    if (existsSync(target)) continue;
    const run = migrateManifest(JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8')));
    if (run.source !== 'recorded') throw new Error(`${id} is not marked as a recorded run`);
    for (const ref of run.artifacts) {
      const bytes = readFileSync(join(source, 'artifacts', `${ref.id}.png`));
      if (createHash('sha256').update(bytes).digest('hex') !== ref.sha256) {
        throw new Error(`Recorded artifact ${ref.id} in ${id} does not match its hash`);
      }
    }
    mkdirSync(join(dataDir, 'runs'), { recursive: true });
    cpSync(source, target, { recursive: true });
    imported.push(id);
  }
  return imported;
}
