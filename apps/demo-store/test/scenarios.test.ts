import { type BuildId, type CandidateBuildId, SCENARIOS } from '@releaselens/contracts';
import type { FastifyInstance } from 'fastify';
import { describe, expect, test } from 'vitest';
import { buildStoreServer } from '../src/server';

const open = (build: BuildId) =>
  buildStoreServer(build === 'baseline' ? { role: 'baseline', initialBuild: 'baseline' } : { role: 'candidate', initialBuild: build });

async function visitor(s: FastifyInstance) {
  const { sessionId, cookieName } = (await s.inject({ method: 'POST', url: '/__fixture/sessions' })).json();
  const cookie = `${cookieName}=${sessionId}`;
  return {
    get: async (url: string) => s.inject({ method: 'GET', url, headers: { cookie } }),
    post: async (url: string, payload: Record<string, string> = {}) => s.inject({ method: 'POST', url, headers: { cookie }, payload }),
  };
}

const finalPage = async (build: BuildId, app: 'shop' | 'clinic' | 'event'): Promise<string> => {
  const v = await visitor(open(build));
  if (app === 'shop') {
    await v.post('/cart/items', { productId: 'canvas-bag' });
    await v.post('/checkout/review', { fullName: 'Ada Testperson', address: '1 Synthetic Way' });
    return (await v.get('/review')).body;
  }
  if (app === 'clinic') {
    await v.post('/clinic/doctor', { doctorId: 'rivera' });
    await v.post('/clinic/slot', { slotId: '1030' });
    await v.post('/clinic/details', { fullName: 'Ada Testperson', phone: '555-0100' });
    return (await v.get('/clinic/review')).body;
  }
  await v.post('/event/details', { fullName: 'Ada Testperson', email: 'ada@example.test' });
  return (await v.get('/event/review')).body;
};
const slots = async (build: BuildId) => {
  const v = await visitor(open(build));
  await v.post('/clinic/doctor', { doctorId: 'rivera' });
  return (await v.get('/clinic/times')).body;
};

const NARROW_HIDE = /@media \(max-width: 480px\)\s*{\s*\.place-order\s*{\s*display:\s*none/;
const stripStyle = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/, '');
const styleOf = (html: string) => /<style>([\s\S]*?)<\/style>/.exec(html)![1]!;

describe('clinic and event apps', () => {
  test('the baseline booking reaches Booking confirmed', async () => {
    const v = await visitor(open('baseline'));
    expect((await v.get('/clinic')).body).toContain('aria-label="Choose Dr. Rivera"');
    await v.post('/clinic/doctor', { doctorId: 'rivera' });
    await v.post('/clinic/slot', { slotId: '1030' });
    await v.post('/clinic/details', { fullName: 'Ada', phone: '555-0100' });
    expect((await v.post('/clinic/book')).headers.location).toBe('/clinic/done');
    expect((await v.get('/clinic/done')).body).toContain('<h1>Booking confirmed</h1>');
  });

  test('the baseline sign-up reaches Seat reserved', async () => {
    const v = await visitor(open('baseline'));
    expect((await v.get('/event')).body).toContain('>Get a seat</a>');
    await v.post('/event/details', { fullName: 'Ada', email: 'ada@example.test' });
    expect((await v.post('/event/reserve')).headers.location).toBe('/event/done');
    expect((await v.get('/event/done')).body).toContain('<h1>Seat reserved</h1>');
  });

  test('a step cannot be skipped: review without details redirects back, and the success page needs a booking', async () => {
    const v = await visitor(open('baseline'));
    expect((await v.get('/clinic/review')).statusCode).toBe(302);
    expect((await v.get('/clinic/done')).statusCode).toBe(302);
    expect((await v.get('/event/review')).statusCode).toBe(302);
    expect((await v.get('/event/done')).statusCode).toBe(302);
  });

  test('sessions are separate, and typed text is escaped', async () => {
    const s = open('baseline');
    const a = await visitor(s);
    const b = await visitor(s);
    await a.post('/event/details', { fullName: '<script>x</script>', email: 'a@example.test' });
    expect((await a.get('/event/review')).body).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect((await b.get('/event/review')).statusCode).toBe(302);
  });
});

describe('planted changes (decision 0012)', () => {
  test.each([['cand-08', 'shop'], ['cand-15', 'clinic'], ['cand-16', 'event']] as const)('%s hides the final control only at narrow widths', async (build, app) => {
    expect(await finalPage(build, app)).toMatch(NARROW_HIDE);
    expect(await finalPage('baseline', app)).not.toContain('max-width: 480px');
  });

  test.each([['cand-09', 'shop', 'Place order'], ['cand-19', 'event', 'Reserve my seat']] as const)('%s gives the final control no tab stop', async (build, app, label) => {
    const control = new RegExp(`<div role="button"[^>]*>${label}</div>`).exec(await finalPage(build, app))?.[0] ?? '';
    expect(control).toContain('onclick=');
    expect(control).not.toMatch(/tabindex|onkey/i);
  });

  test.each([['cand-11', 'shop', 'Place order'], ['cand-17', 'event', 'Reserve my seat']] as const)('%s submits on pointer press, once', async (build, app, label) => {
    const control = new RegExp(`<button type="submit" class="place-order"[^>]*>${label}</button>`).exec(await finalPage(build, app))?.[0] ?? '';
    expect(control).toMatch(/onpointerdown="[^"]*requestSubmit\(\)/);
    expect(control).toMatch(/onclick="if\(this\.dataset\.sent\)event\.preventDefault\(\)"/);
  });

  test('cand-12 disables Confirm booking; the baseline does not', async () => {
    const tag = (html: string) => html.match(/<button[^>]*class="place-order"[^>]*>/)?.[0] ?? '';
    expect(tag(await finalPage('cand-12', 'clinic'))).toMatch(/\sdisabled/);
    expect(tag(await finalPage('baseline', 'clinic'))).toBe('<button type="submit" class="place-order">');
  });

  test('cand-13 makes time slots focusable without key handling', async () => {
    const slot = /<div role="button"[^>]*>10:30 AM<\/div>/.exec(await slots('cand-13'))?.[0] ?? '';
    expect(slot).toContain('tabindex="0"');
    expect(slot).toContain('onclick=');
    expect(slot).not.toMatch(/onkey/i);
    expect(await slots('baseline')).toMatch(/<button[^>]*>10:30 AM<\/button>/);
  });

  test.each([['cand-10', 'shop'], ['cand-14', 'clinic'], ['cand-18', 'event']] as const)('%s changes only styling, visibly', async (build, app) => {
    const cand = await finalPage(build, app);
    const base = await finalPage('baseline', app);
    expect(stripStyle(cand)).toBe(stripStyle(base));
    expect(styleOf(cand)).not.toBe(styleOf(base));
  });

  test('hidden and extra builds carry no new look: their styling matches the baseline except narrow-width hiding', async () => {
    const same: [CandidateBuildId, 'shop' | 'clinic' | 'event'][] = [['cand-09', 'shop'], ['cand-11', 'shop'], ['cand-13', 'clinic'], ['cand-17', 'event'], ['cand-19', 'event']];
    for (const [build, app] of same) expect(styleOf(await finalPage(build, app)), build).toBe(styleOf(await finalPage('baseline', app)));
    expect(styleOf(await finalPage('cand-15', 'clinic')).replace(/@media \(max-width: 480px\)[^}]*}\s*}/, '').trim()).toBe(styleOf(await finalPage('baseline', 'clinic')).trim());
  });

  test('a build changes only its own app', async () => {
    for (const scenario of SCENARIOS) {
      for (const { id } of scenario.builds) {
        for (const other of SCENARIOS.filter((s) => s.id !== scenario.id)) {
          expect(await finalPage(id, other.id), `${id} on ${other.id}`).toBe(await finalPage('baseline', other.id));
        }
      }
    }
  });

  test('pages load nothing from another origin', async () => {
    for (const app of ['shop', 'clinic', 'event'] as const) expect(await finalPage('baseline', app)).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  });
});

describe('previews (decision 0013)', () => {
  const preview = (build: BuildId) => buildStoreServer({ role: build === 'baseline' ? 'baseline' : 'candidate', initialBuild: build, preview: { cookieName: `rl_preview_${build}` } });

  test('each instance uses its own cookie, so the old and new previews keep separate carts in one browser', async () => {
    const jar: Record<string, string> = {};
    const use = async (s: FastifyInstance, method: 'GET' | 'POST', url: string, payload?: object) => {
      const res = await s.inject({ method, url, payload, headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') } });
      const set = res.headers['set-cookie'];
      if (set) { const [k, v] = String(set).split(';')[0]!.split('='); jar[k!] = v!; }
      return res;
    };
    const oldApp = preview('baseline');
    const newApp = preview('cand-08');
    await use(oldApp, 'POST', '/cart/items', { productId: 'canvas-bag' });
    await use(newApp, 'GET', '/cart');
    expect((await use(oldApp, 'GET', '/cart')).body).toContain('Canvas Bag');
    expect((await use(newApp, 'GET', '/cart')).body).toContain('Your cart is empty');
  });

  test('a preview cannot be switched to another build, restarts with a fresh session, and only redirects locally', async () => {
    const s = preview('cand-08');
    expect((await s.inject({ method: 'PUT', url: '/__fixture/build', payload: { build: 'cand-09' } })).statusCode).toBe(409);
    const restart = await s.inject({ url: '/__preview/restart?to=/products' });
    expect([restart.statusCode, restart.headers.location]).toEqual([302, '/products']);
    for (const to of ['//evil.test', 'https://evil.test', '/\\evil.test']) expect((await s.inject({ url: `/__preview/restart?to=${encodeURIComponent(to)}` })).statusCode).toBe(400);
  });

  test('the stores under test have no restart route', async () => {
    expect((await open('cand-08').inject({ url: '/__preview/restart?to=/products' })).statusCode).toBe(404);
  });
});
