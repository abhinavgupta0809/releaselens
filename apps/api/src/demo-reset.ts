import { mkdir, readdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import type { FixtureClient } from './fixture-client';

export type DemoResetInput = { results: boolean };
export type DemoResetResult = { sessionsCleared: number; storesReached: number; archivedRuns: number; archive: string | null };
export type DemoReset = (input: DemoResetInput) => Promise<DemoResetResult>;

/**
 * Puts the demo back to its start: no carts, bookings or seats, and (when asked) no past results or decisions.
 * Results are moved aside, never deleted. Test cases, evaluation results and the AI spend record are not touched.
 */
export function createDemoReset(deps: {
  dataDir: string;
  origins: { baseline: string; candidate: string };
  fixtures: FixtureClient;
  /** Puts the recorded example runs back. */
  restoreRecorded: () => string[];
  forgetRuns: () => void;
  now?: () => Date;
}): DemoReset {
  return async ({ results }) => {
    let sessionsCleared = 0;
    let storesReached = 0;
    for (const origin of [deps.origins.baseline, deps.origins.candidate]) {
      const cleared = await deps.fixtures.reset(origin);
      if (cleared === null) continue; // Not running: its state is in memory and starts empty.
      storesReached += 1;
      sessionsCleared += cleared;
    }
    await deps.fixtures.setBuild(deps.origins.candidate, 'cand-01').catch(() => undefined);
    if (!results) return { sessionsCleared, storesReached, archivedRuns: 0, archive: null };

    const runsDir = join(deps.dataDir, 'runs');
    const runs = (await readdir(runsDir).catch(() => [] as string[])).filter((id) => /^run_[a-z0-9_]+$/.test(id));
    const name = `archive/${(deps.now?.() ?? new Date()).toISOString().replace(/[:.]/g, '-')}`;
    const archive = join(deps.dataDir, name);
    await mkdir(archive, { recursive: true });
    for (const id of runs) await rename(join(runsDir, id), join(archive, id));
    deps.forgetRuns();
    deps.restoreRecorded();
    return { sessionsCleared, storesReached, archivedRuns: runs.length, archive: name };
  };
}
