import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { loadFrozenSet } from '../scripts/lib/cases';
import { renderPrompt } from '@releaselens/analysis';

const root = resolve(import.meta.dirname, '../..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

/** Every module a file reaches through relative imports inside eval/scripts. */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, spec] of read(file).matchAll(/from '(\.[^']+)'/g)) {
    const next = `${resolve(root, file, '..', spec!).replace(`${root}/`, '')}.ts`;
    if (next.startsWith('eval/scripts/')) reach(next, seen);
  }
  return seen;
}

describe('the answer key never reaches a model (decision 0012)', () => {
  test.each(['models', 'judge', 'detect', 'freeze-demo', 'label-sheet', 'unseen-run'])('%s.ts and everything it imports do not touch ground truth', (name) => {
    for (const file of reach(`eval/scripts/${name}.ts`)) {
      const code = read(file).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
      expect(code, file).not.toMatch(/ground-truth|loadGold|p1-scenarios|p0-cases|unseen\/labels|second-labels|unseen-score/);
    }
  });

  test('no frozen prompt contains a build id, a planted-change description, or a release name', () => {
    const truth = JSON.parse(read('eval/ground-truth/p1-scenarios.json')) as { description: string }[];
    for (const c of loadFrozenSet(resolve(root, 'eval/cases/demo-v1'))) {
      const p = renderPrompt(c.bundle, c.run.request.flowHash);
      const text = `${p.system}\n${p.user}`;
      expect(text).not.toMatch(/cand-\d\d|Next release|480px|pointerdown/);
      for (const t of truth) expect(text).not.toContain(t.description);
    }
  });
});
