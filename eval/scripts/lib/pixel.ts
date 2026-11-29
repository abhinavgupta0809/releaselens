// A basic screenshot comparison (decision 0012 §6): the baseline a visual diff gives on the same evidence.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProfilePair, Run } from '@releaselens/contracts';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

export function diffRatio(a: Buffer, b: Buffer): number {
  const x = PNG.sync.read(a);
  const y = PNG.sync.read(b);
  if (x.width !== y.width || x.height !== y.height) return 1;
  return pixelmatch(x.data, y.data, undefined, x.width, x.height, { threshold: 0.1 }) / (x.width * x.height);
}

/** The largest difference between matching screenshots: steps both sides passed, plus the failed step's "before" frame. */
export function pairMaxDiff(run: Run, pair: ProfilePair, runDir: string): { max: number; frames: number; where: string | null } {
  let max = 0;
  let frames = 0;
  let where: string | null = null;
  for (const b of pair.baseline?.steps ?? []) {
    const c = pair.candidate?.steps.find((s) => s.stepId === b.stepId);
    if (!c || c.status === 'not_executed' || b.status === 'not_executed') continue;
    for (const stage of c.status === 'passed' && b.status === 'passed' ? (['before', 'after'] as const) : (['before'] as const)) {
      const find = (side: 'baseline' | 'candidate') => run.artifacts.find((a) => a.side === side && a.profileId === pair.profileId && a.stepId === b.stepId && a.stage === stage);
      const [l, r] = [find('baseline'), find('candidate')];
      if (!l || !r) continue;
      const read = (id: string) => readFileSync(join(runDir, 'artifacts', `${id}.png`));
      if (!existsSync(join(runDir, 'artifacts', `${l.id}.png`)) || !existsSync(join(runDir, 'artifacts', `${r.id}.png`))) continue;
      frames += 1;
      const d = diffRatio(read(l.id), read(r.id));
      if (d > max) {
        max = d;
        where = `${b.stepId}/${stage}`;
      }
    }
  }
  return { max, frames, where };
}
