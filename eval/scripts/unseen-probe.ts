// After scoring only: looks at the silent misses by hand, outside the product's runner. Changes no label or score.
import { chromium } from 'playwright';
import { loadReleases, unseenServer } from './lib/unseen';
const all = loadReleases('eval/unseen/releases.json');
const b = await chromium.launch();
const START = { shop: '/products', clinic: '/clinic', event: '/event' } as const;
const FIRST = { shop: 'Add Canvas Bag to cart', clinic: 'Choose Dr. Rivera', event: 'Get a seat' } as const;
for (const [id, w, h] of [['u08', 427, 320], ['u08', 320, 240], ['u10', 390, 844], ['u10', 320, 240], ['u22', 390, 844], ['u22', 320, 240]] as const) {
  const r = all.find((x) => x.id === id)!;
  const app = unseenServer(r); const o = await app.listen({ host: '127.0.0.1', port: 0 });
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  await p.goto(o + START[r.app]);
  const t = p.getByRole(r.app === 'event' ? 'link' : 'button', { name: FIRST[r.app], exact: true });
  const hit = () => t.evaluate((el) => { const q = el.getBoundingClientRect(); const x = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return { y: Math.round(q.y), inView: q.bottom > 0 && q.top < innerHeight, onTop: !!x && (el === x || el.contains(x)) }; });
  // What a person can do: the wheel, over the page and over the control's own card.
  let seen = await hit();
  for (let i = 0; i < 40 && !seen.onTop; i += 1) { await p.mouse.move(w / 2, (i % 4 + 0.5) * (h / 4)); await p.mouse.wheel(0, 120); await p.waitForTimeout(25); seen = await hit(); }
  const wheel = seen; await t.scrollIntoViewIfNeeded(); await p.waitForTimeout(50);
  console.log(id, `${w}x${h}`, 'after wheel:', JSON.stringify(wheel), '| after the test tool scrolls:', JSON.stringify(await hit()));
  await app.close();
}
const { FlowSchema } = await import('@releaselens/contracts'); const { readFileSync } = await import('node:fs'); const { FLOW_OF } = await import('./lib/unseen');
for (const id of ['u12', 'u19', 'u20']) {
  const r = all.find((x) => x.id === id)!; const app = unseenServer(r); const posts: string[] = [];
  app.addHook('onRequest', async (q) => { if (q.method !== 'GET') posts.push(q.url); });
  const o = await app.listen({ host: '127.0.0.1', port: 0 }); const p = await (await b.newContext({ viewport: { width: 1280, height: 960 } })).newPage();
  const flow = FlowSchema.parse(JSON.parse(readFileSync(`fixtures/flows/${FLOW_OF[r.app]}.json`, 'utf8'))); const d = JSON.parse(readFileSync(`fixtures/data/${flow.fixtureRef}.json`, 'utf8'));
  for (const s of flow.steps) {
    if (s.type === 'navigate') await p.goto(o + s.path);
    if (s.type === 'enterText' && s.target.by === 'label') await p.getByLabel(s.target.text, { exact: true }).fill(d[s.valueRef.slice(8)]);
    if (s.type === 'activate' && s.target.by === 'role') { const t = p.getByRole(s.target.role, { name: s.target.name, exact: true }); if (s.id === 'submit') { posts.length = 0; await t.dblclick({ timeout: 4000 }).catch(() => console.log('dblclick interrupted')); await p.waitForTimeout(1200); } else { await t.click(); await p.waitForLoadState(); } }
  }
  console.log(id, 'requests the server received from a real double-click:', posts.length, posts, await p.locator('h1').innerText());
  await app.close();
}
await b.close();
