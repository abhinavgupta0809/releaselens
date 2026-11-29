// Screenshots of the demo-app screens from real runs. Needs `pnpm dev:prototype` running. Usage: tsx scripts/capture-demo-apps.ts <out dir>
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const out = resolve(process.argv[2] ?? 'docs/status');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const shoot = (name: string, fullPage = true) => page.screenshot({ path: join(out, `${name}.png`), fullPage });

await page.goto('http://127.0.0.1:3000/');
await page.getByRole('img').first().waitFor();
await shoot('demo-start');
for (const [release, name] of [['Shop: Next release A', 'demo-shop-a'], ['Shop: Next release B', 'demo-shop-b'], ['Event: Next release B', 'demo-event-b']] as const) {
  await page.goto('http://127.0.0.1:3000/');
  await page.getByRole('radio', { name: release, exact: true }).check();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await page.waitForURL(/\/runs\/run_/); // the start page lists earlier runs' statuses too
  await page.getByText(/All requested work finished/).waitFor({ timeout: 180_000 });
  await page.waitForTimeout(800);
  await shoot(name);
}
await browser.close();
