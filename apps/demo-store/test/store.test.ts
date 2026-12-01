import type { FastifyInstance } from 'fastify';
import { describe, expect, test } from 'vitest';
import { buildStoreServer, storeListenOptions } from '../src/server';

type Build = 'baseline' | 'cand-01' | 'cand-02' | 'cand-03' | 'cand-04' | 'cand-05' | 'cand-06' | 'cand-07';

const cookieFrom = (res: { headers: Record<string, unknown> }): string => {
  const raw = res.headers['set-cookie'];
  const first = Array.isArray(raw) ? raw[0] : raw;
  return String(first).split(';')[0]!;
};

async function newSession(s: FastifyInstance): Promise<string> {
  const res = await s.inject({ method: 'POST', url: '/__fixture/sessions' });
  const { sessionId, cookieName } = res.json();
  return `${cookieName}=${sessionId}`;
}

const addToCart = (s: FastifyInstance, cookie: string, productId: string) =>
  s.inject({ method: 'POST', url: '/cart/items', headers: { cookie }, payload: { productId } });

const cartPage = async (s: FastifyInstance, cookie: string) =>
  (await s.inject({ method: 'GET', url: '/cart', headers: { cookie } })).body;

async function reachReview(s: FastifyInstance): Promise<{ cookie: string; html: string }> {
  const cookie = await newSession(s);
  await addToCart(s, cookie, 'canvas-bag');
  await s.inject({
    method: 'POST',
    url: '/checkout/review',
    headers: { cookie },
    payload: { fullName: 'Ada Testperson', address: '1 Synthetic Way, Testville' },
  });
  const html = (await s.inject({ method: 'GET', url: '/review', headers: { cookie } })).body;
  return { cookie, html };
}

async function reviewPage(build: Build): Promise<string> {
  const s = build === 'baseline'
    ? buildStoreServer({ role: 'baseline', initialBuild: 'baseline' })
    : buildStoreServer({ role: 'candidate', initialBuild: build });
  return (await reachReview(s)).html;
}

const placeOrderTag = (html: string) => html.match(/<button[^>]*class="place-order"[^>]*>/)?.[0] ?? '';
const stripStyle = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/, '<style></style>');
const putBuild = (s: FastifyInstance, build: string) =>
  s.inject({ method: 'PUT', url: '/__fixture/build', payload: { build } });

describe('demo store', () => {
  test('manual baseline checkout reaches Order confirmed', async () => {
    const s = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
    const { cookie } = await reachReview(s);
    const placed = await s.inject({ method: 'POST', url: '/orders', headers: { cookie } });
    expect(placed.statusCode).toBe(303);
    expect(placed.headers.location).toBe('/confirmation');
    const html = (await s.inject({ method: 'GET', url: '/confirmation', headers: { cookie } })).body;
    expect(html).toContain('<h1>Order confirmed</h1>');
  });

  test('first visit without a session sets a fixture cookie', async () => {
    const s = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
    const res = await s.inject({ method: 'GET', url: '/products' });
    expect(cookieFrom(res)).toMatch(/^rl_fixture_session=/);
    expect(res.body).toContain('aria-label="Add Canvas Bag to cart"');
    expect(res.body).toContain('>View cart</a>');
  });

  test('cand-02 disables Place order with items in cart; baseline does not', async () => {
    expect(placeOrderTag(await reviewPage('cand-02'))).toMatch(/\sdisabled/);
    expect(placeOrderTag(await reviewPage('baseline'))).not.toMatch(/\sdisabled/);
    expect(placeOrderTag(await reviewPage('baseline'))).not.toBe('');
  });

  test('cand-03 hides Place order only under max-width 480px', async () => {
    expect(await reviewPage('cand-03')).toMatch(/@media \(max-width: 480px\)\s*{\s*\.place-order\s*{\s*display:\s*none/);
    expect(await reviewPage('baseline')).not.toContain('max-width: 480px');
  });

  test('cand-04 renders Place order as a pointer-only control: button role, no tab stop, no key handler', async () => {
    const page = await reviewPage('cand-04');
    const control = /<div role="button"[^>]*>Place order<\/div>/.exec(page)?.[0] ?? '';
    expect(control).toContain('onclick=');
    expect(control).not.toMatch(/tabindex|onkey/i);
    expect(page).not.toMatch(/<button[^>]*>Place order/);
    expect(await reviewPage('baseline')).toMatch(/<button type="submit" class="place-order">Place order<\/button>/);
  });

  test('cand-05 renders Place order as a focusable control with a click handler but no key handling', async () => {
    const page = await reviewPage('cand-05');
    const control = /<div role="button"[^>]*>Place order<\/div>/.exec(page)?.[0] ?? '';
    expect(control).toContain('onclick=');
    expect(control).toContain('tabindex="0"');
    expect(control).not.toMatch(/onkey/i);
    expect(page).not.toMatch(/<button[^>]*>Place order/);
  });

  test('cand-06 keeps a native Place order button that also submits on pointerdown, once', async () => {
    const page = await reviewPage('cand-06');
    const control = /<button type="submit" class="place-order"[^>]*>Place order<\/button>/.exec(page)?.[0] ?? '';
    expect(control).toMatch(/onpointerdown="[^"]*requestSubmit\(\)/);
    // The click after a pointer press must not submit a second time.
    expect(control).toMatch(/onclick="if\(this\.dataset\.sent\)event\.preventDefault\(\)"/);
    expect(control).not.toMatch(/onkey/i);
  });

  test('cand-07 hides the brand link text from assistive technology and renders order lines as divs', async () => {
    const page = await reviewPage('cand-07');
    expect(page).toContain('<a class="brand" href="/products"><span aria-hidden="true">Marlow Goods</span></a>');
    expect(page).toMatch(/<div class="summary-lines"><div>Canvas Bag × 1/);
    expect(page).not.toMatch(/<ul>/);
    expect(page).toMatch(/<button type="submit" class="place-order">Place order<\/button>/);
  });

  test('cand-01 differs from baseline only inside <style>', async () => {
    const cand = await reviewPage('cand-01');
    const base = await reviewPage('baseline');
    expect(stripStyle(cand)).toBe(stripStyle(base));
    expect(cand).not.toBe(base);
  });

  test('baseline role refuses build changes; candidate validates build id', async () => {
    const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
    const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-01' });
    expect((await putBuild(baseline, 'cand-02')).statusCode).toBe(409);
    expect((await putBuild(candidate, 'cand-02')).statusCode).toBe(200);
    expect((await candidate.inject({ method: 'GET', url: '/__fixture/build' })).json()).toEqual({ build: 'cand-02' });
    expect((await putBuild(candidate, 'cand-99')).statusCode).toBe(400);
    expect((await candidate.inject({ method: 'GET', url: '/__fixture/health' })).json()).toEqual({
      ok: true, role: 'candidate', build: 'cand-02',
    });
  });

  test('fixture sessions are isolated and reset clears them', async () => {
    const s = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
    const a = await newSession(s);
    const b = await newSession(s);
    await addToCart(s, a, 'canvas-bag');
    expect(await cartPage(s, a)).toContain('Canvas Bag');
    expect(await cartPage(s, b)).not.toContain('Canvas Bag');
    const reset = await s.inject({ method: 'POST', url: '/__fixture/reset' });
    expect(reset.json().cleared).toBeGreaterThanOrEqual(2);
    expect(await cartPage(s, a)).not.toContain('Canvas Bag');
  });

  test('user-entered text is escaped on the review page', async () => {
    const s = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
    const cookie = await newSession(s);
    await addToCart(s, cookie, 'canvas-bag');
    await s.inject({ method: 'POST', url: '/checkout/review', headers: { cookie }, payload: { fullName: '<script>x</script>', address: 'A' } });
    const html = (await s.inject({ method: 'GET', url: '/review', headers: { cookie } })).body;
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
  });

  test('the store always binds to loopback, even if HOST is set', () => {
    expect(storeListenOptions({ HOST: '0.0.0.0', STORE_ROLE: 'candidate' })).toEqual({ host: '127.0.0.1', port: 4101 });
    expect(storeListenOptions({ PORT: '5000' })).toEqual({ host: '127.0.0.1', port: 5000 });
  });
});
