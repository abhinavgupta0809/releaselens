import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type BuildId, SCENARIOS } from '@releaselens/contracts';
import { describe, expect, test } from 'vitest';
import { buildStoreServer } from '../../demo-store/src/server';

// The clickable prototypes are generated files (scripts/build-prototypes.ts). These checks fail if the store changes
// and nobody rebuilt them.
const root = resolve(import.meta.dirname, '../public/prototypes');
const versions = SCENARIOS.flatMap((s) => [{ dir: `${s.id}-live`, build: 'baseline' as BuildId, app: s.id }, ...s.builds.map((b) => ({ dir: b.id, build: b.id as BuildId, app: s.id }))]);
const page = (dir: string, file: string) => readFileSync(resolve(root, dir, file), 'utf8');
const LAST: Record<string, { file: string; calls: [string, Record<string, string>?][]; get: string }> = {
  shop: { file: 'review-bag.html', calls: [['/cart/items', { productId: 'canvas-bag' }], ['/checkout/review', { fullName: 'Ada Testperson', address: '1 Synthetic Way' }]], get: '/review' },
  clinic: { file: 'review-rivera-1030.html', calls: [['/clinic/doctor', { doctorId: 'rivera' }], ['/clinic/slot', { slotId: '1030' }], ['/clinic/details', { fullName: 'Ada Testperson', phone: '555-0100' }]], get: '/clinic/review' },
  event: { file: 'review.html', calls: [['/event/details', { fullName: 'Ada Testperson', email: 'ada@example.test' }]], get: '/event/review' },
};

describe.each(versions)('$dir', ({ dir, build, app }) => {
  test('every link and form leads to a page that exists, and nothing points at a server or another site', () => {
    for (const file of readdirSync(resolve(root, dir))) {
      const html = page(dir, file);
      const targets = [...html.matchAll(/(?:href|action)="([^"]*)"/g)].map((m) => m[1]!);
      expect(targets.length, file).toBeGreaterThan(0);
      for (const t of targets) expect(existsSync(resolve(root, dir, t)), `${file} → ${t}`).toBe(true);
      expect(html.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''), file).not.toMatch(/https?:\/\//);
    }
  });

  test('its last screen is the real app’s own page: same styles and same final control', async () => {
    const store = buildStoreServer(build === 'baseline' ? { role: 'baseline', initialBuild: build } : { role: 'candidate', initialBuild: build });
    const { sessionId, cookieName } = (await store.inject({ method: 'POST', url: '/__fixture/sessions' })).json();
    const headers = { cookie: `${cookieName}=${sessionId}` };
    for (const [url, payload] of LAST[app]!.calls) await store.inject({ method: 'POST', url, payload, headers });
    const real = (await store.inject({ method: 'GET', url: LAST[app]!.get, headers })).body;
    const copy = page(dir, LAST[app]!.file);
    const style = (h: string) => /<style>([\s\S]*?)<\/style>/.exec(h)![1];
    const control = (h: string) => /<(\w+)[^>]*class="place-order"[^>]*>[^<]*<\/\1>/.exec(h)![0];
    expect(style(copy)).toBe(style(real));
    expect(control(copy)).toBe(control(real));
  });
});
