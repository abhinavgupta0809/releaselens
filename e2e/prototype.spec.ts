import { expect, type Page, test } from '@playwright/test';

async function startRun(page: Page, build: string, profiles: RegExp[]) {
  await page.goto('/');
  await page.getByLabel('Candidate build').selectOption({ label: build });
  for (const box of await page.getByRole('checkbox').all()) await box.uncheck();
  for (const name of profiles) await page.getByRole('checkbox', { name }).check();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page).toHaveURL(/\/runs\/run_/);
}

async function expectImagesLoaded(page: Page) {
  const images = await page.getByRole('img').all();
  expect(images.length).toBeGreaterThan(0);
  for (const img of images) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => (i.complete ? i.naturalWidth : 0))).toBeGreaterThan(0);
  }
}

test('regression → review → reload keeps the review', async ({ page }) => {
  await startRun(page, 'Candidate build 02', [/Standard pointer/]);
  await expect(page.getByText('Observed regression', { exact: true })).toBeVisible({ timeout: 90_000 });
  await expectImagesLoaded(page);
  await expect(page.getByText(/Deterministic evidence summary|Live AI explanation|AI explanation unavailable/)).toBeVisible();
  await page.getByRole('radio', { name: 'Confirmed regression' }).check();
  await page.getByRole('radio', { name: 'Fix before release' }).check();
  await page.getByLabel('Note').fill('Place order cannot be used.');
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(page.getByText(/Saved revision 1/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Confirmed regression' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Fix before release' })).toBeChecked();
  await expect(page.getByText(/Saved revision 1/)).toBeVisible();
});

test('benign control shows no detected regression', async ({ page }) => {
  await startRun(page, 'Candidate build 01', [/Standard pointer/]);
  await expect(page.getByText('No regression detected in 1 completed comparison')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText(/safe/i)).toHaveCount(0);
});

test('reflow emulation is labelled honestly and native zoom is not claimed', async ({ page }) => {
  await startRun(page, 'Candidate build 03', [/Standard pointer/, /Reflow emulation/, /Native 400%/]);
  await expect(page.getByText(/^Partially completed/)).toBeVisible({ timeout: 150_000 });
  const reflow = page.getByRole('region', { name: /Reflow emulation/ });
  await expect(reflow.getByText('Observed regression', { exact: true })).toBeVisible();
  await expect(reflow.getByText('Emulation — not native browser zoom')).toBeVisible();
  await expect(page.getByRole('region', { name: /Standard pointer/ }).getByText('No detected regression', { exact: true })).toBeVisible();
  await expect(page.getByText(/Not executed — unsupported/).first()).toBeVisible();
});
