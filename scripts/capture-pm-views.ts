// Saves full-page screenshots of the PM-facing views (test case editor, results report,
// runs history) to docs/status/ for reviewers. Requires a running prototype; start it with
// model calls off so no budget is spent:  RL_DISABLE_DOTENV=1 RL_DATA_DIR=.capture-data pnpm dev:prototype
// Usage: pnpm demo:capture-pm
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright';

const base = 'http://127.0.0.1:3000';
const out = resolve(import.meta.dirname, '..', 'docs/status');
mkdirSync(out, { recursive: true });

async function settle(page: Page) {
  for (const img of await page.getByRole('img').all()) await img.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function runReport(page: Page, build: string, profiles: RegExp[], file: string) {
  await page.goto(`${base}/advanced`);
  await page.getByRole('radio', { name: 'Earlier test builds' }).check();
  await page.getByLabel('Candidate build').selectOption({ label: build });
  for (const box of await page.getByRole('checkbox').all()) await box.uncheck();
  for (const name of profiles) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await page.waitForURL(/\/runs\/run_/);
  await page.locator('.verdict-status').filter({ hasText: /^(All requested work finished|Partially completed|Failed|Cancelled) —/ }).waitFor({ timeout: 180_000 });
  await settle(page);
  await page.screenshot({ path: resolve(out, file), fullPage: true });
  console.log(`${build} → docs/status/${file} (${page.url()})`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });

await runReport(page, 'Candidate build 04', [/Standard pointer/, /Keyboard only/], 'pm-report-cand04-keyboard.png');
await runReport(page, 'Candidate build 02', [/Standard pointer/], 'pm-report-cand02-standard.png');

await page.goto(`${base}/test-cases/new?from=checkout`);
await page.waitForLoadState('networkidle');
await page.screenshot({ path: resolve(out, 'pm-test-case-editor.png'), fullPage: true });
console.log('test case editor → docs/status/pm-test-case-editor.png');

await page.goto(`${base}/runs`);
await page.waitForLoadState('networkidle');
await page.screenshot({ path: resolve(out, 'pm-runs-history.png'), fullPage: true });
console.log('runs history → docs/status/pm-runs-history.png');

await browser.close();
