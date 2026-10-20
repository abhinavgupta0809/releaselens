import { isAbsolute, resolve } from 'node:path';

export const REPO_ROOT = resolve(import.meta.dirname, '../../..');

export type ApiConfig = {
  host: '127.0.0.1';
  port: number;
  dataDir: string;
  origins: { baseline: string; candidate: string };
};

// Phase 0 is local and single-user: the API always binds to loopback and only
// knows the two fixture origins. Ports may be overridden; hosts may not.
export function loadConfig(env: NodeJS.ProcessEnv): ApiConfig {
  const dataDir = env.RL_DATA_DIR ?? 'data';
  return {
    host: '127.0.0.1',
    port: Number(env.API_PORT ?? 3001),
    dataDir: isAbsolute(dataDir) ? dataDir : resolve(REPO_ROOT, dataDir),
    origins: {
      baseline: `http://127.0.0.1:${Number(env.BASELINE_PORT ?? 4100)}`,
      candidate: `http://127.0.0.1:${Number(env.CANDIDATE_PORT ?? 4101)}`,
    },
  };
}
