// Real Chromium zoom (decisions 0002, 0016): the browser's own zoom setting, changed through a worker-only extension
// in a throwaway profile. Never CSS zoom, a device scale factor or a narrower window. Every execution proves it took effect.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { type BrowserContext, chromium, type Page } from 'playwright';

const EXTENSION = resolve(import.meta.dirname, '../../../extensions/zoom-control');
const WINDOW = { width: 1280, height: 960 };
const SETUP_PATH = '/__releaselens_zoom_setup';

export type ZoomEvidence = { requested: number; reported: number; widthAt100: number; widthZoomed: number };
export type ZoomedBrowser = {
  context: BrowserContext;
  page: Page;
  browserVersion: string;
  /** Sets the zoom and measures it. Throws when the browser doesn't confirm it. Call after the request rules are in place. */
  apply: (origin: string) => Promise<ZoomEvidence>;
  /** Null when the page is still at the requested zoom, otherwise what was measured. */
  drift: () => Promise<string | null>;
  /** What the person sees: all 1280×960 pixels. page.screenshot() returns a shrunken picture under native zoom. */
  screenshot: () => Promise<Buffer>;
  close: () => Promise<void>;
};

const near = (value: number, target: number, by: number) => Math.abs(value - target) <= by;

export async function openZoomed(factor: number): Promise<ZoomedBrowser> {
  const profile = await mkdtemp(join(tmpdir(), 'rl-zoom-'));
  const drop = () => rm(profile, { recursive: true }).catch(() => undefined);
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: 'chromium', headless: true, viewport: null, locale: 'en-US', timezoneId: 'UTC',
      args: [`--window-size=${WINDOW.width},${WINDOW.height + 87}`, `--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    });
  } catch (err) {
    await drop();
    throw err;
  }
  const close = async () => {
    await context.close().catch(() => undefined);
    await drop();
  };
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 10_000 }));
    const page = context.pages()[0] ?? (await context.newPage());
    const cdp = await context.newCDPSession(page);
    const size = () => page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight, ratio: window.devicePixelRatio }));
    let widthAt100 = WINDOW.width;
    let ratioAt100 = 1;

    const apply = async (origin: string): Promise<ZoomEvidence> => {
      // A blank page on the same address, answered here and never sent to the app, so the app's first real page is already zoomed.
      const setup = new URL(SETUP_PATH, origin).toString();
      await page.route(setup, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>zoom</title>' }));
      await page.goto(setup);
      const before = await size();
      // The window's own bars differ between machines: correct the window until the page area is the standard profile's.
      if (before.height !== WINDOW.height || before.width !== WINDOW.width) {
        const { windowId, bounds } = await cdp.send('Browser.getWindowForTarget');
        await cdp.send('Browser.setWindowBounds', { windowId, bounds: { width: (bounds.width ?? WINDOW.width) + WINDOW.width - before.width, height: (bounds.height ?? WINDOW.height) + WINDOW.height - before.height } });
        await page.waitForFunction(([w]) => window.innerWidth === w, [WINDOW.width], { timeout: 2_000 }).catch(() => undefined);
      }
      const at100 = await size();
      widthAt100 = at100.width;
      ratioAt100 = at100.ratio;
      const { zoom } = await worker.evaluate(
        ([prefix, f]) => (globalThis as unknown as { releaselensZoom: { set: (p: string, f: number, s: string) => Promise<{ zoom: number }> } }).releaselensZoom.set(prefix, f, 'per-origin'),
        [origin, factor] as const,
      );
      await page.waitForFunction(([w]) => Math.abs(window.innerWidth - w!) <= 2, [widthAt100 / factor], { timeout: 5_000 }).catch(() => undefined);
      const zoomed = await size();
      await page.unroute(setup);
      if (!near(widthAt100, WINDOW.width, 16) || !near(zoom, factor, 0.01) || !near(zoomed.width, widthAt100 / factor, 2) || !near(zoomed.ratio, ratioAt100 * factor, 0.05)) {
        throw new Error(`Browser zoom ${factor * 100}% was not confirmed: the browser reported ${Math.round(zoom * 100)}% and the page was ${zoomed.width} px wide (from ${widthAt100}).`);
      }
      return { requested: factor, reported: zoom, widthAt100, widthZoomed: zoomed.width };
    };

    return {
      context, page, close, apply,
      browserVersion: context.browser()?.version() ?? 'unknown',
      drift: async () => {
        const s = await size();
        return near(s.width, widthAt100 / factor, 2) && near(s.ratio, ratioAt100 * factor, 0.05) ? null : `${s.width} px wide, pixel ratio ${s.ratio}`;
      },
      screenshot: async () => {
        // Chromium never answers a capture that a page change interrupts, so each try has a limit; the second sees the new page.
        for (const limitMs of [2_000, 5_000]) {
          const shot = cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
          shot.catch(() => undefined); // An abandoned try fails when the browser closes.
          let timer: ReturnType<typeof setTimeout> | undefined;
          const done = await Promise.race([shot, new Promise<null>((r) => { timer = setTimeout(() => r(null), limitMs); })]);
          clearTimeout(timer);
          if (done) return Buffer.from(done.data, 'base64');
        }
        throw new Error('The zoomed page could not be captured.');
      },
    };
  } catch (err) {
    await close();
    throw err;
  }
}
