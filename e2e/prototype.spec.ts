import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

async function startRun(page: Page, build: string, profiles: RegExp[]) {
  await page.goto('/advanced');
  await page.getByRole('radio', { name: 'Earlier test builds' }).check();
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

test('keyboard-only defect: mouse passes, keyboard fails, and the report says why in plain English', async ({ page }) => {
  await startRun(page, 'Candidate build 04', [/Standard pointer/, /Keyboard only/]);
  const keyboard = page.getByRole('region', { name: /Keyboard only/ });
  await expect(keyboard.getByText('Observed regression', { exact: true })).toBeVisible({ timeout: 150_000 });
  await expect(page.getByRole('region', { name: /Standard pointer/ }).getByText('No detected regression', { exact: true })).toBeVisible();
  await expect(page.getByText(/Someone using only a keyboard can.t reach the "Place order" button on the new version/).first()).toBeVisible();
  await expect(page.getByText(/safe/i)).toHaveCount(0);
});

test('keyboard activation defect: Place order takes focus but Enter does nothing, said in plain English', async ({ page }) => {
  await startRun(page, 'Candidate build 05', [/Standard pointer/, /Keyboard only/]);
  const keyboard = page.getByRole('region', { name: /Keyboard only/ });
  await expect(keyboard.getByText('Observed regression', { exact: true })).toBeVisible({ timeout: 150_000 });
  await expect(page.getByRole('region', { name: /Standard pointer/ }).getByText('No detected regression', { exact: true })).toBeVisible();
  await expect(page.getByText(/the "Place order" button could be reached with Tab, but pressing Enter did nothing/).first()).toBeVisible();
  await expect(page.getByText(/safe/i)).toHaveCount(0);
});

test('pointer cancellation: Place order acts on press, so a mis-press cannot be cancelled, said in plain English', async ({ page }) => {
  await startRun(page, 'Candidate build 06', [/Standard pointer/, /Pointer slip-off/]);
  const slip = page.getByRole('region', { name: /Pointer slip-off/ });
  await expect(slip.getByText('Observed regression', { exact: true })).toBeVisible({ timeout: 150_000 });
  await expect(page.getByRole('region', { name: /Standard pointer/ }).getByText('No detected regression', { exact: true })).toBeVisible();
  await expect(page.getByText(/presses the "Place order" button by mistake.*can.t cancel it on the new version/).first()).toBeVisible();
  await expect(page.getByText(/safe/i)).toHaveCount(0);
});

test('accessibility tree: cand-07 passes every check, and the report shows what assistive technology is told differently', async ({ page }) => {
  await startRun(page, 'Candidate build 07', [/Standard pointer/]);
  await expect(page.getByText('No regression detected in 1 completed comparison')).toBeVisible({ timeout: 90_000 });
  const panel = page.getByRole('region', { name: 'What assistive technology is told' });
  await expect(panel.getByText(/what the new version tells assistive technology changed/)).toBeVisible();
  await expect(panel.getByText(/The link "Demo Store" no longer has a name/)).toBeVisible();
  await expect(panel.getByText(/A list was removed/)).toBeVisible();
  await expect(panel.getByText(/not a screen-reader test/)).toBeVisible();
  await expect(page.getByText(/safe/i)).toHaveCount(0);
});

test.describe('your app (custom target, decision 0004)', () => {
  // The demo store stands in for "your app": two URLs and a pasted flow, no fixture control by the API.
  const checkoutFlow = readFileSync(resolve(import.meta.dirname, '../fixtures/flows/checkout-v1.json'), 'utf8');

  async function startCustomRun(page: Page, candidateUrl: string) {
    await page.goto('/advanced');
    await page.getByRole('radio', { name: /Your app/ }).check();
    await page.getByLabel(/Baseline URL/).fill('http://127.0.0.1:4300');
    await page.getByLabel(/Candidate URL/).fill(candidateUrl);
    await page.getByLabel('Flow (JSON)').fill(checkoutFlow);
    await expect(page.getByText(/Flow “Complete checkout”: 10 steps/)).toBeVisible();
    await page.getByRole('button', { name: 'Run comparison' }).click();
  }

  test('two URLs and a flow produce a real comparison report', async ({ page, request }) => {
    await request.put('http://127.0.0.1:4301/__fixture/build', { data: { build: 'cand-02' } });
    await startCustomRun(page, 'http://127.0.0.1:4301');
    await expect(page).toHaveURL(/\/runs\/run_/);
    await expect(page.getByText('Observed regression', { exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText('http://127.0.0.1:4301', { exact: true })).toBeVisible();
    await expect(page.getByText(/app’s own data is not reset/)).toBeVisible();
    await expectImagesLoaded(page);
  });

  test('a public host that is not allowlisted is refused with a reason', async ({ page }) => {
    await startCustomRun(page, 'https://example.com');
    await expect(page.getByRole('alert')).toContainText('RL_ALLOWED_TARGET_HOSTS');
    await expect(page).toHaveURL(/\/advanced$/);
  });

  test('an invalid flow cannot be submitted', async ({ page }) => {
    await page.goto('/advanced');
    await page.getByRole('radio', { name: /Your app/ }).check();
    await page.getByLabel('Flow (JSON)').fill('{ "steps": [ { "type": "runScript" } ] }');
    await expect(page.getByRole('list', { name: 'Flow problems' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run comparison' })).toBeDisabled();
  });
});

test.describe('demo apps (decision 0012)', () => {
  async function startDemo(page: Page, release: string) {
    await page.goto('/');
    await page.getByRole('link', { name: release, exact: true }).click();
    await page.getByRole('link', { name: /Next: see the code difference/ }).click();
    await page.getByRole('link', { name: /Next: test it like people/ }).click();
    await page.getByRole('button', { name: 'Run the test' }).click();
    await expect(page).toHaveURL(/\/runs\/run_/);
  }

  test('shop: the missing button is the headline, the replay stops on it, and the decision survives a refresh', async ({ page }) => {
    await startDemo(page, 'Shop: Next release A');
    await expect(page.getByRole('img', { name: /latest screen the test saw/ }).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('People on a small screen can’t buy a bag on the next release.')).toBeVisible({ timeout: 150_000 });
    const card = page.getByRole('region', { name: /Small screen/ });
    await expect(card.getByText('Stuck here')).toBeVisible();
    await expect(card.getByText('The control is not visible on this screen')).toBeVisible();
    await expect(card.getByText('Taps here')).toBeVisible();
    await expect(card.getByText('It’s here on the other version. Missing here.')).toBeVisible();
    await expect(card.getByRole('region', { name: 'How this was tested' }).getByText(/A real browser tried both/)).toBeVisible();
    await expect(card.getByRole('region', { name: 'How far to trust this' }).getByText('12 of 12')).toBeVisible();
    await card.getByRole('button', { name: 'Start over' }).click();
    await expect(card.getByText('Step 1 of 10')).toBeVisible();
    await card.getByRole('button', { name: 'Play' }).click();
    await expect(card.getByText('Stuck here')).toBeVisible({ timeout: 30_000 });
    await page.getByRole('radio', { name: 'Confirmed regression' }).check();
    await page.getByRole('radio', { name: 'Fix before release' }).check();
    await page.getByRole('button', { name: 'Save review' }).click();
    await expect(page.getByText(/Saved revision 1/)).toBeVisible();
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Confirmed regression' })).toBeChecked();
    await expect(page.getByText(/safe/i)).toHaveCount(0);
  });

  test('clinic: a time slot the keyboard cannot use stops people without a mouse', async ({ page }) => {
    await startDemo(page, 'Clinic: Next release B');
    await expect(page.getByText('People without a mouse can’t book a visit on the next release.')).toBeVisible({ timeout: 150_000 });
  });

  test('event: a slipped press still submits, and the replay shows the two outcomes side by side', async ({ page }) => {
    await startDemo(page, 'Event: Next release B');
    await expect(page.getByText('A press made by mistake can’t be cancelled on the next release.')).toBeVisible({ timeout: 150_000 });
    await expect(page.getByText('Let go outside the button: nothing happened')).toBeVisible();
    await expect(page.getByText('Let go outside the button: it went through anyway')).toBeVisible();
  });

  test('a full redesign that breaks nothing raises no alarm', async ({ page }) => {
    await startDemo(page, 'Shop: Next release C');
    await expect(page.getByText('No regression detected in 4 completed comparisons')).toBeVisible({ timeout: 150_000 });
    await expect(page.getByText(/safe/i)).toHaveCount(0);
  });
});

test.describe('the walk-through (decision 0013)', () => {
  test('both versions are really usable: a visitor can buy on the old one and not on the new one at phone size', async ({ page }) => {
    await page.goto('/compare/cand-08');
    await page.getByRole('button', { name: 'Phone size' }).click();
    for (const [title, buys] of [['Live today: use it yourself', true], ['Next release A: use it yourself', false]] as const) {
      const app = page.frameLocator(`iframe[title="${title}"]`);
      await app.getByRole('button', { name: 'Add Canvas Bag to cart' }).click();
      await app.getByRole('link', { name: 'View cart' }).click();
      await app.getByRole('button', { name: 'Checkout' }).click();
      await app.getByLabel('Full name').fill('Ada');
      await app.getByLabel('Address').fill('1 Way');
      await app.getByRole('button', { name: 'Review order' }).click();
      await expect(app.getByRole('heading', { name: 'Review your order' })).toBeVisible();
      if (buys) {
        await app.getByRole('button', { name: 'Place order' }).click();
        await expect(app.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
      } else {
        await expect(app.getByRole('button', { name: 'Place order' })).toBeHidden();
      }
    }
    // Start over empties only that version's cart.
    await page.getByRole('region', { name: 'Live today, usable' }).getByRole('button', { name: 'Start over' }).click();
    await expect(page.frameLocator('iframe[title="Live today: use it yourself"]').getByText('(0 in cart)')).toBeVisible();
    await expect(page.frameLocator('iframe[title="Next release A: use it yourself"]').getByRole('heading', { name: 'Review your order' })).toBeVisible();
  });

  test('old flow and new flow are shown screen by screen, and an unreached screen is never a picture', async ({ page }) => {
    await page.goto('/compare/cand-12');
    await expect(page.getByRole('list', { name: 'Old flow' }).getByRole('img')).toHaveCount(5);
    const next = page.getByRole('list', { name: 'New flow' });
    await expect(next.getByRole('img')).toHaveCount(4);
    await expect(next.getByText('Couldn’t get here')).toBeVisible();
  });

  test('the start page leads to a result in four named steps, with a way back at each', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Walk through the shop example/ }).click();
    await expect(page.getByRole('navigation', { name: 'Steps' }).getByText('Try both versions')).toBeVisible();
    await page.getByRole('link', { name: /Next: see the code difference/ }).click();
    await expect(page.getByText('The difference doesn’t say').first()).toBeVisible();
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Use both versions yourself' })).toBeVisible();
    await page.goto('/compare/nope');
    await expect(page.getByRole('link', { name: /Choose an app/ })).toBeVisible();
  });
});
