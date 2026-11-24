import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Flow } from '@releaselens/contracts';

// Values typed by enterText steps come from local files named by the flow's
// fixtureRef: <ref>.local.json (gitignored; for real test-account credentials)
// wins over <ref>.json. They are read when needed and never stored in a run,
// sent to the browser UI, or included in model input.
export type LoadValues = (fixtureRef: string) => Record<string, string> | null;

const FIXTURE_REF = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function createValuesLoader(dir: string): LoadValues {
  return (fixtureRef) => {
    if (!FIXTURE_REF.test(fixtureRef)) return null;
    for (const name of [`${fixtureRef}.local.json`, `${fixtureRef}.json`]) {
      let text: string;
      try {
        text = readFileSync(join(dir, name), 'utf8');
      } catch {
        continue;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        return null;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      return Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === 'string'));
    }
    return null;
  };
}

/** Value keys the flow's enterText steps need that the values do not define. */
export function missingValueKeys(flow: Flow, values: Record<string, string> | null): string[] {
  const needed = flow.steps.flatMap((s) => (s.type === 'enterText' ? [s.valueRef.slice('fixture.'.length)] : []));
  return [...new Set(needed)].filter((key) => values?.[key] === undefined);
}
