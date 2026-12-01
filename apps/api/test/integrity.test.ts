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
    for (const other of filesUnder('packages/runner/src').filter((p) => !p.endsWith('execute.ts') && !p.endsWith('zoom.ts'))) {
      expect(readFileSync(other, 'utf8')).not.toContain('.evaluate(');
    }
  });

  test('zoom.ts reads the page size and calls the zoom extension, and scripts nothing else (decision 0016)', () => {
    const source = readFileSync(resolve(root, 'packages/runner/src/zoom.ts'), 'utf8');
    expect(source.match(/\.evaluate\(/g)).toHaveLength(2);
    expect(source).toMatch(/page\.evaluate\(\(\) => \(\{ width: window\.innerWidth, height: window\.innerHeight, ratio: window\.devicePixelRatio \}\)\)/);
    expect(source).toMatch(/worker\.evaluate\([\s\S]{0,200}releaselensZoom/);
    expect(source).not.toMatch(/addInitScript|addStyleTag|addScriptTag|style\.zoom|deviceScaleFactor:|setDeviceMetricsOverride/);
  });
});
