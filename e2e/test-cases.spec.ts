import { expect, test } from '@playwright/test';

// P2-01: a PM writes and saves a test case without code, then runs the saved version.
// NOT YET RUN: written on feat/test-cases while the shared e2e ports were in use by other work.
test('a copied built-in is edited, saved as a new version, and that version runs against old vs new', async ({ page, request }) => {
  await request.put('http://127.0.0.1:4301/__fixture/build', { data: { build: 'cand-02' } });
  await page.goto('/test-cases');
  await page.getByRole('link', { name: 'Complete checkout', exact: true }).click();
  await page.getByRole('button', { name: 'Copy to edit' }).click();
  await page.getByLabel('Name', { exact: true }).fill(`Checkout copy ${Date.now()}`);
  await page.getByRole('button', { name: 'Save test case' }).click();
  await expect(page).toHaveURL(/\/test-cases\/checkout-copy-/);

  await page.getByLabel('Step 8: checkpoint description').fill('Order ready to place');
  await page.getByRole('button', { name: 'Save as version 2' }).click();
  await expect(page.getByText(/Saved as version 2/)).toBeVisible();

  await page.getByRole('button', { name: 'Run against old vs new' }).click();
  await expect(page.getByText(/version 2: 10 steps/)).toBeVisible();
  await page.getByLabel(/Baseline URL/).fill('http://127.0.0.1:4300');
  await page.getByLabel(/Candidate URL/).fill('http://127.0.0.1:4301');
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page).toHaveURL(/\/runs\/run_/);
  await expect(page.locator('#result-headline')).toBeVisible({ timeout: 90_000 });
  await page.getByText('For engineers: every check, step, screenshot and raw error').click();
  await expect(page.getByText('Observed regression', { exact: true })).toBeVisible();
});

test('validation problems are shown in plain English and block saving', async ({ page }) => {
  await page.goto('/test-cases/new');
  await page.getByLabel('Step 1: page address').fill('checkout');
  await page.getByRole('button', { name: 'Save test case' }).click();
  await expect(page.getByRole('list', { name: 'Test case problems' })).toContainText('Give the test case a name');
  await expect(page.getByRole('list', { name: 'Test case problems' })).toContainText('the page address must start with /');
  await expect(page).toHaveURL(/\/test-cases\/new$/);
});
