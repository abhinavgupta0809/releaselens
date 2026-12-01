// What the web app shows about each demo release before any test runs (decision 0013), captured from the real apps:
//   apps/web/public/flows/*.jpg          every screen of the old and new flow, laptop and phone size
//   apps/web/src/generated/prototypes.json   what looks different on each screen, which screens were reached, and the real HTML, CSS and API differences
// A screen is captured only if a mouse user got there; otherwise it is recorded as not reached. No labels are read.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type BuildId, SCENARIOS, type ScenarioId } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium, type Page } from 'playwright';
import { diffRatio } from '../eval/scripts/lib/pixel';
import { lineDiff } from './lib/line-diff';
import { type Change, type Item, readItems, screenChanges } from './lib/screen-changes';

const root = resolve(import.meta.dirname, '..');
const shots = resolve(root, 'apps/web/public/flows');
rmSync(shots, { recursive: true, force: true });
mkdirSync(shots, { recursive: true });
mkdirSync(resolve(root, 'apps/web/src/generated'), { recursive: true });

const SIZES = { laptop: { width: 1200, height: 750 }, phone: { width: 390, height: 780 } } as const;
type Size = keyof typeof SIZES;
type Screen = { id: string; label: string; act: (p: Page) => Promise<void> };
const click = (role: 'button' | 'link', name: string) => async (p: Page) => {
  const before = p.url();
  await p.getByRole(role, { name, exact: true }).click({ timeout: 1_500 });
  // A version may send in the background and move on a moment later.
  if (!before.endsWith('/products')) await p.waitForURL((u) => u.toString() !== before, { timeout: 1_500 }).catch(() => undefined);
  await p.waitForLoadState('load');
  if (p.url() === before && !before.endsWith('/products')) throw new Error(`${name} did nothing`);
};
const fill = (values: Record<string, string>, button: string) => async (p: Page) => {
  for (const [label, value] of Object.entries(values)) await p.getByLabel(label, { exact: true }).fill(value);
  await click('button', button)(p);
};
const FLOWS: Record<ScenarioId, { start: string; first: string; screens: Screen[] }> = {
  shop: { start: '/products', first: 'Pick a product', screens: [
    { id: 'cart', label: 'Check the cart', act: async (p) => { await click('button', 'Add Canvas Bag to cart')(p); await click('link', 'View cart')(p); } },
    { id: 'details', label: 'Enter your address', act: click('button', 'Checkout') },
    { id: 'review', label: 'Review the order', act: fill({ 'Full name': 'Ada Testperson', Address: '1 Synthetic Way' }, 'Review order') },
    { id: 'done', label: 'Order placed', act: click('button', 'Place order') },
  ] },
  clinic: { start: '/clinic', first: 'Choose a doctor', screens: [
    { id: 'times', label: 'Pick a time', act: click('button', 'Choose Dr. Rivera') },
    { id: 'details', label: 'Enter your details', act: click('button', '10:30 AM') },
    { id: 'review', label: 'Review the booking', act: fill({ 'Full name': 'Ada Testperson', Phone: '555-0100' }, 'Review booking') },
    { id: 'done', label: 'Visit booked', act: click('button', 'Confirm booking') },
  ] },
  event: { start: '/event', first: 'See the event', screens: [
    { id: 'details', label: 'Enter your details', act: click('link', 'Get a seat') },
    { id: 'review', label: 'Check your seat', act: fill({ 'Full name': 'Ada Testperson', Email: 'ada@example.test' }, 'Continue') },
    { id: 'done', label: 'Seat reserved', act: click('button', 'Reserve my seat') },
  ] },
};

const browser = await chromium.launch();
type Box = { x: number; y: number; width: number; height: number } | null;
const LAST: Record<ScenarioId, string> = { shop: 'Place order', clinic: 'Confirm booking', event: 'Reserve my seat' };
type Captured = { lastControl: Record<Size, Box>; screens: { id: string; label: string; reached: Record<Size, boolean> }[]; items: Record<string, Item[]>; pngs: Record<string, Buffer>; html: string[]; css: string[]; api: string[] };

async function capture(build: BuildId, app: ScenarioId, name: string): Promise<Captured> {
  const flow = FLOWS[app];
  const screens = [{ id: 'start', label: flow.first }, ...flow.screens].map((s) => ({ id: s.id, label: s.label, reached: { laptop: false, phone: false } }));
  const lastControl: Record<Size, Box> = { laptop: null, phone: null };
  const items: Record<string, Item[]> = {};
  const pngs: Record<string, Buffer> = {};
  let html: string[] = [];
  let css: string[] = [];
  const api: string[] = [];
  for (const size of Object.keys(SIZES) as Size[]) {
    const store = buildStoreServer(build === 'baseline' ? { role: 'baseline', initialBuild: build } : { role: 'candidate', initialBuild: build });
    const origin = await store.listen({ host: '127.0.0.1', port: 0 });
    const page = await browser.newPage({ viewport: SIZES[size] });
    if (size === 'laptop') {
      page.on('response', (r) => {
        if (r.url().startsWith(origin)) api.push(`${r.request().method()} ${new URL(r.url()).pathname} → ${r.status()}`);
      });
    }
    const shoot = async (id: string) => {
      await page.screenshot({ path: resolve(shots, `${name}-${size}-${id}.jpg`), type: 'jpeg', quality: 82 });
      pngs[`${size}/${id}`] = await page.screenshot();
      items[`${size}/${id}`] = await page.evaluate<Item[]>(`(() => { const __name = (f) => f; return (${readItems.toString()})(); })()`); // tsx wraps functions in __name
      screens.find((s) => s.id === id)!.reached[size] = true;
      if (id === 'review') lastControl[size] = await page.getByRole('button', { name: LAST[app], exact: true }).boundingBox({ timeout: 500 }).catch(() => null);
      if (size !== 'laptop') return;
      const source = await page.content();
      const style = /<style>([\s\S]*?)<\/style>/.exec(source)?.[1] ?? '';
      css = style.split('\n').map((l) => l.trim()).filter(Boolean);
      html = html.concat(`<!-- ${id} -->`, source.replace(/<style>[\s\S]*?<\/style>/, '').replace(/></g, '>\n<').split('\n').map((l) => l.trim()).filter(Boolean));
    };
    await page.goto(origin + flow.start);
    await shoot('start');
    for (const s of flow.screens) {
      try {
        await s.act(page);
      } catch {
        break; // nobody with a mouse gets further on this version at this size
      }
      await shoot(s.id);
    }
    await page.close();
    await store.close();
  }
  return { screens, lastControl, items, pngs, html, css, api };
}

const out: Record<string, unknown> = {};
for (const s of SCENARIOS) {
  const live = await capture('baseline', s.id, `${s.id}-live`);
  out[`${s.id}-live`] = { screens: live.screens, lastControl: live.lastControl };
  for (const b of s.builds) {
    const next = await capture(b.id, s.id, b.id);
    // Compare only screens both versions reached, so a blocked flow isn't reported as deleted code.
    const shared = new Set(next.screens.filter((x) => x.reached.laptop).map((x) => x.id));
    const keep = (lines: string[]) => {
      let on = true;
      return lines.filter((l) => {
        const m = /^<!-- (\w+) -->$/.exec(l);
        if (m) on = shared.has(m[1]!);
        return on;
      });
    };
    const diff = (a: string[], c: string[]) => {
      const lines = lineDiff(a, c);
      const changed = lines.filter((l) => l.kind !== 'same');
      return { added: changed.filter((l) => l.kind === 'added').length, removed: changed.filter((l) => l.kind === 'removed').length, lines: changed };
    };
    const calls = Math.min(live.api.length, next.api.length);
    // Screens only one version reached have nothing to compare.
    const looks: Record<string, { changes: Change[]; pixels: number }> = {};
    for (const key of Object.keys(next.items).filter((k) => live.items[k])) {
      looks[key] = { changes: screenChanges(live.items[key]!, next.items[key]!, SIZES[key.split('/')[0] as Size]), pixels: diffRatio(live.pngs[key]!, next.pngs[key]!) };
    }
    out[b.id] = {
      looks,
      screens: next.screens,
      lastControl: next.lastControl,
      code: {
        html: diff(keep(live.html), keep(next.html)),
        css: diff(live.css, next.css),
        api: { calls, changed: live.api.slice(0, calls).filter((c, i) => c !== next.api[i]).length, list: next.api.slice(0, calls) },
      },
    };
  }
}
await browser.close();
writeFileSync(resolve(root, 'apps/web/src/generated/prototypes.json'), `${JSON.stringify({ capturedAt: new Date().toISOString(), sizes: SIZES, versions: out })}\n`);
for (const [k, v] of Object.entries(out) as [string, any][]) if (v.code) console.log(k, 'html', `+${v.code.html.added}-${v.code.html.removed}`, 'css', `+${v.code.css.added}-${v.code.css.removed}`, 'api', `${v.code.api.changed}/${v.code.api.calls}`, v.screens.map((s: any) => `${s.id}:${+s.reached.laptop}${+s.reached.phone}`).join(' '));
