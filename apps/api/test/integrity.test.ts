import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');

function filesUnder(dir: string): string[] {
  const abs = resolve(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).flatMap((name) => {
    const path = join(abs, name);
    return statSync(path).isDirectory() ? filesUnder(join(dir, name)) : [path];
  });
}

describe('integrity boundaries', () => {
  test('runner, analysis, API and prompts never reference evaluator ground truth', () => {
    const offenders = ['packages/runner/src', 'packages/analysis/src', 'apps/api/src', 'prompts']
      .flatMap(filesUnder)
      .filter((path) => readFileSync(path, 'utf8').includes('ground-truth'));
    expect(offenders).toEqual([]);
  });

  test('the runner never forces actions, moves focus programmatically, or dispatches synthetic events', () => {
    const offenders = filesUnder('packages/runner/src').filter((path) =>
      /force:\s*true|\.focus\(|dispatchEvent\(|\.fill\(/.test(readFileSync(path, 'utf8')));
    expect(offenders).toEqual([]);
  });

  test('page.evaluate in the runner is limited to the read-only measure helper', () => {
    const source = readFileSync(resolve(root, 'packages/runner/src/execute.ts'), 'utf8');
    const calls = source.match(/\.evaluate\(/g) ?? [];
    expect(calls).toHaveLength(1);
    expect(source).toMatch(/async function measure[\s\S]*?\.evaluate\(\(\) => \(\{\s*innerWidth: window\.innerWidth/);
    for (const other of filesUnder('packages/runner/src').filter((p) => !p.endsWith('execute.ts'))) {
      expect(readFileSync(other, 'utf8')).not.toContain('.evaluate(');
    }
  });
});
