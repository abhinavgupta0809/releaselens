// Start-page thumbnails: the first page of each demo app, as each build serves it. Re-run after changing the store's look.
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { type BuildId, SCENARIOS } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';
import { chromium } from 'playwright';

const out = resolve(import.meta.dirname, '../apps/web/public/thumbs');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
async function shoot(build: BuildId, path: string, name: string) {
  const store = buildStoreServer(build === 'baseline' ? { role: 'baseline', initialBuild: build } : { role: 'candidate', initialBuild: build });
  const origin = await store.listen({ host: '127.0.0.1', port: 0 });
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  await page.goto(origin + path);
  await page.screenshot({ path: resolve(out, `${name}.png`) });
  await page.close();
  await store.close();
}
for (const s of SCENARIOS) {
  await shoot('baseline', s.startPath, `${s.id}-today`);
  for (const b of s.builds) await shoot(b.id, s.startPath, b.id);
}
await browser.close();
