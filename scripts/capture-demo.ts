// Drives the running prototype UI through the three demo cases and saves full-page
// report screenshots to docs/status/ for teammates. Requires `pnpm dev:prototype`.
// If .env has a model key, each regression finding makes one live model call.
// Usage: pnpm demo:capture
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, type Page } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'docs/status');
mkdirSync(out, { recursive: true });

const cases = [
  { file: 'p0-regression-cand02-standard.png', build: 'Candidate build 02', profiles: [/Standard pointer/] },
  { file: 'p0-benign-cand01-standard.png', build: 'Candidate build 01', profiles: [/Standard pointer/] },
  { file: 'p0-reflow-cand03-three-profiles.png', build: 'Candidate build 03', profiles: [/Standard pointer/, /Reflow emulation/, /Native 400%/] },
];

async function run(page: Page, c: (typeof cases)[number]): Promise<string> {
  await page.goto('http://127.0.0.1:3000/advanced');
  await page.getByRole('radio', { name: 'Earlier test builds' }).check();
  await page.getByLabel('Candidate build').selectOption({ label: c.build });
  for (const box of await page.getByRole('checkbox').all()) await box.uncheck();
  for (const name of c.profiles) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await page.waitForURL(/\/runs\/run_/);
  // Wait on the run status line itself (role=status in the verdict header), not any page text.
  await page.locator('.verdict-status').filter({ hasText: /^(All requested work finished|Partially completed|Failed|Cancelled) —/ }).waitFor({ timeout: 180_000 });
  for (const img of await page.getByRole('img').all()) await img.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: resolve(out, c.file), fullPage: true });
  return page.url().split('/').pop()!;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
for (const c of cases) console.log(`${c.build}: run ${await run(page, c)} → docs/status/${c.file}`);
await browser.close();
