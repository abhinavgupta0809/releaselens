// Native 400% zoom capability spike (BUILD_PLAN §8.2, backlog P0-04/P1-01).
// Measures whether Chromium's own zoom, set through a worker-only extension,
// actually takes effect and survives navigation. It does NOT change the
// zoom400 profile; it only records evidence.
// Usage: pnpm spike:zoom [--headed]
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type BrowserContext, type Page, type Worker } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const extension = resolve(root, 'extensions/zoom-control');
const headed = process.argv.includes('--headed');

type Check = { name: string; pass: boolean; measured: unknown; expected: string; informational?: boolean };
const checks: Check[] = [];
const check = (name: string, pass: boolean, measured: unknown, expected: string, informational = false) =>
  checks.push({ name, pass, measured, expected, informational });

const metrics = (page: Page) =>
  page.evaluate(() => ({
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    outerWidth: window.outerWidth,
    outerHeight: window.outerHeight,
    devicePixelRatio: window.devicePixelRatio,
    visualViewport: window.visualViewport ? { width: window.visualViewport.width, height: window.visualViewport.height, scale: window.visualViewport.scale } : null,
  }));

const near = (value: number, target: number, tolerance: number) => Math.abs(value - target) <= tolerance;

async function serviceWorker(context: BrowserContext): Promise<Worker> {
  return context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker', { timeout: 10_000 });
}

async function runScope(scope: 'per-origin' | 'per-tab', origin: string, candidateOrigin: string) {
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'rl-zoom-')), {
    channel: 'chromium',
    headless: !headed,
    viewport: null,
    args: ['--window-size=1280,960', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    const worker = await serviceWorker(context);
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${origin}/products`);
    const calibration = await metrics(page);
    const browserVersion = context.browser()?.version() ?? (await page.evaluate(() => navigator.userAgent));

    const zoomResult = await worker.evaluate(
      ([prefix, s]) => (globalThis as unknown as { releaselensZoom: { set: (p: string, f: number, s: string) => Promise<unknown> } }).releaselensZoom.set(prefix, 4, s),
      [origin, scope] as const,
    );
    await page.waitForTimeout(500);
    const zoomed = await metrics(page);
    const shot = await page.screenshot();

    await page.getByRole('link', { name: 'View cart', exact: true }).click();
    await page.waitForLoadState('load');
    const afterNav = await metrics(page);
    const zoomAfterNav = await worker.evaluate(
      (prefix) => (globalThis as unknown as { releaselensZoom: { get: (p: string) => Promise<unknown> } }).releaselensZoom.get(prefix),
      origin,
    );

    // Person-reproducible defect check: cand-03 at native 400% zoom, same tab.
    let placeOrderVisible: boolean | null = null;
    if (scope === 'per-origin') {
      const tab = await context.newPage();
      await tab.goto(`${candidateOrigin}/products`);
      await worker.evaluate(
        ([prefix]) => (globalThis as unknown as { releaselensZoom: { set: (p: string, f: number, s: string) => Promise<unknown> } }).releaselensZoom.set(prefix, 4, 'per-origin'),
        [candidateOrigin] as const,
      );
      await tab.getByRole('button', { name: 'Add Canvas Bag to cart', exact: true }).click();
      await tab.getByRole('link', { name: 'View cart', exact: true }).click();
      await tab.getByRole('button', { name: 'Checkout', exact: true }).click();
      await tab.getByLabel('Full name', { exact: true }).click();
      await tab.keyboard.type('Ada Testperson');
      await tab.getByLabel('Address', { exact: true }).click();
      await tab.keyboard.type('1 Synthetic Way');
      await tab.getByRole('button', { name: 'Review order', exact: true }).click();
      await tab.waitForLoadState('load');
      placeOrderVisible = await tab.getByRole('button', { name: 'Place order', exact: true, includeHidden: true }).isVisible();
      await tab.close();
    }

    return { scope, calibration, zoomResult, zoomed, screenshot: { bytes: shot.length, width: shot.readUInt32BE(16), height: shot.readUInt32BE(20) }, afterNav, zoomAfterNav, placeOrderVisible, browserVersion };
  } finally {
    await context.close();
  }
}

const baseline = buildStoreServer({ role: 'baseline', initialBuild: 'baseline' });
const candidate = buildStoreServer({ role: 'candidate', initialBuild: 'cand-03' });
const origin = await baseline.listen({ host: '127.0.0.1', port: 0 });
const candidateOrigin = await candidate.listen({ host: '127.0.0.1', port: 0 });

const results: Record<string, unknown> = {};
let fatal: string | null = null;
try {
  for (const scope of ['per-origin', 'per-tab'] as const) {
    const r = await runScope(scope, origin, candidateOrigin);
    results[scope] = r;
    const z = (r.zoomResult as { zoom: number }).zoom;
    const zAfter = (r.zoomAfterNav as { zoom: number }).zoom;
    check(`${scope}: calibration width at 100%`, near(r.calibration.innerWidth, 1280, 16), r.calibration.innerWidth, '≈1280 CSS px (±16)', scope === 'per-tab');
    // getZoom returns a float (observed 3.9999999999999996), so compare with a tolerance.
    const info = scope === 'per-tab'; // Chrome documents per-tab zoom as reset on navigation; per-origin is the candidate path.
    check(`${scope}: getZoom after setZoom(4)`, near(z, 4, 1e-6), z, '4 (±1e-6)', info);
    check(`${scope}: CSS width at 400%`, near(r.zoomed.innerWidth, 320, 8), r.zoomed.innerWidth, '≈320 CSS px (±8)', info);
    check(`${scope}: devicePixelRatio at 400%`, near(r.zoomed.devicePixelRatio, 4, 0.05), r.zoomed.devicePixelRatio, '≈4', info);
    check(`${scope}: zoom after full navigation`, near(zAfter, 4, 1e-6) && near(r.afterNav.innerWidth, 320, 8), { zoom: zAfter, innerWidth: r.afterNav.innerWidth }, 'zoom 4 and ≈320 CSS px', info);
    if (r.placeOrderVisible !== null) check(`${scope}: cand-03 Place order hidden at native 400%`, r.placeOrderVisible === false, r.placeOrderVisible, 'false (defect reproduces)');
  }
} catch (err) {
  fatal = err instanceof Error ? err.message : String(err);
} finally {
  await baseline.close();
  await candidate.close();
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outPath = resolve(root, `docs/decisions/evidence/zoom-spike-${headed ? 'headed' : 'headless'}-${stamp}.json`);
const report = { ranAt: new Date().toISOString(), mode: headed ? 'headed' : 'headless', host: `${process.platform}/${process.arch}`, node: process.version, fatal, checks, results };
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);

for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}${c.informational ? ' (info)' : ''}  ${c.name}: measured ${JSON.stringify(c.measured)}; expected ${c.expected}`);
if (fatal) console.log(`FATAL ${fatal}`);
console.log(`Evidence: ${outPath.replace(`${root}/`, '')}`);
const gating = checks.filter((c) => !c.informational);
process.exit(!fatal && gating.length > 0 && gating.every((c) => c.pass) ? 0 : 1);
