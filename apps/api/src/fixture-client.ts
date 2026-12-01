import type { CandidateBuildId } from '@releaselens/contracts';

// Client for the demo store's test-only control routes.
export type FixtureClient = {
  health(origin: string): Promise<{ ok: boolean; build: string | null }>;
  setBuild(origin: string, build: CandidateBuildId): Promise<void>;
  getBuild(origin: string): Promise<string | null>;
  createSession(origin: string): Promise<{ sessionId: string; cookieName: string }>;
  /** Forgets every visitor session. Null when the app isn't reachable. */
  reset(origin: string): Promise<number | null>;
};

const TIMEOUT_MS = 5_000;

async function call(origin: string, path: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${origin}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} on ${origin} returned HTTP ${res.status}`);
  return res.json();
}

export function createFixtureClient(): FixtureClient {
  return {
    async health(origin) {
      try {
        const body = (await call(origin, '/__fixture/health')) as { ok?: boolean; build?: string };
        return { ok: body.ok === true, build: body.build ?? null };
      } catch {
        return { ok: false, build: null };
      }
    },
    async setBuild(origin, build) {
      await call(origin, '/__fixture/build', {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ build }),
      });
    },
    async getBuild(origin) {
      try {
        return ((await call(origin, '/__fixture/build')) as { build?: string }).build ?? null;
      } catch {
        return null;
      }
    },
    async reset(origin) {
      try {
        return ((await call(origin, '/__fixture/reset', { method: 'POST' })) as { cleared: number }).cleared;
      } catch {
        return null;
      }
    },
    async createSession(origin) {
      return (await call(origin, '/__fixture/sessions', { method: 'POST' })) as { sessionId: string; cookieName: string };
    },
  };
}
