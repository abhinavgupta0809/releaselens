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
  await expect(panel.getByText(/The link "Marlow Goods" no longer has a name/)).toBeVisible();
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
    await card.getByRole('button', { name: 'Click through it yourself' }).click();
    await expect(card.frameLocator('iframe[title="Live today: click through it"]').getByRole('button', { name: 'Place order' })).toBeVisible();
    await expect(card.frameLocator('iframe[title="Next release A: click through it"]').getByRole('button', { name: 'Place order' })).toBeHidden();
    await card.getByRole('button', { name: 'What the test saw' }).click();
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
  test('both phones can be clicked through: a visitor can buy on the old one and not on the new one', async ({ page }) => {
    await page.goto('/compare/cand-08');
    await page.getByRole('button', { name: 'Phone' }).click();
    await page.getByRole('button', { name: 'Try it yourself' }).click();
    for (const [name, buys] of [['Live today', true], ['Next release A', false]] as const) {
      const app = page.frameLocator(`iframe[title="${name}: click through it"]`);
      const where = page.getByRole('region', { name: `${name}, clickable` });
      await app.getByRole('button', { name: 'Add Canvas Bag to cart' }).click();
      await expect(app.getByText('(1 in cart)')).toBeVisible();
      await app.getByRole('link', { name: 'View cart' }).click();
      await expect(where.getByText('Screen 2 of 5: Check the cart')).toBeVisible();
      await app.getByRole('button', { name: 'Checkout' }).click();
      await app.getByLabel('Full name').fill('Grace Hopper');
      await app.getByLabel('Address').fill('1 Way');
      await app.getByRole('button', { name: 'Review order' }).click();
      await expect(app.getByText('Ship to: Grace Hopper, 1 Way')).toBeVisible();
      if (buys) {
        await app.getByRole('button', { name: 'Place order' }).click();
        await expect(app.getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
        await expect(where.getByText('Finished: order placed')).toBeVisible();
      } else {
        await expect(app.getByRole('button', { name: 'Place order' })).toBeHidden();
      }
    }
    await page.getByRole('region', { name: 'Live today, clickable' }).getByRole('button', { name: 'Start over' }).click();
    await expect(page.frameLocator('iframe[title="Live today: click through it"]').getByText('(0 in cart)')).toBeVisible();
    // Any screen in the flow opens on both.
    await page.getByRole('button', { name: /^Screen 4, Review the order/ }).click();
    for (const name of ['Live today', 'Next release A']) await expect(page.frameLocator(`iframe[title="${name}: click through it"]`).getByRole('heading', { name: 'Review your order' })).toBeVisible();
  });

  test('the planted problems are real in the prototypes: keyboard, slipped press and disabled button', async ({ page }) => {
    const frame = (p: Page, name: string) => p.frameLocator(`iframe[title="${name}: click through it"]`);
    // Shop B: Tab never lands on Place order; on the old version it does and Enter buys.
    await page.goto('/compare/cand-09');
    await page.getByRole('button', { name: 'Try it yourself' }).click();
    await page.getByRole('button', { name: /^Screen 4, Review the order/ }).click();
    for (const [name, reaches] of [['Live today', true], ['Next release B', false]] as const) {
      await frame(page, name).getByRole('heading', { name: 'Review your order' }).click();
      await page.keyboard.press('Tab'); // Place order is the next thing after the heading
      await expect(frame(page, name).locator('.place-order:focus')).toHaveCount(reaches ? 1 : 0);
      if (reaches) {
        await page.keyboard.press('Enter');
        await expect(frame(page, name).getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
      }
    }
    // Event B: pressing, sliding off and letting go submits on the new version only.
    await page.goto('/compare/cand-17');
    await page.getByRole('button', { name: 'Try it yourself' }).click();
    await page.getByRole('button', { name: /^Screen 3, Check your seat/ }).click();
    for (const [name, submits] of [['Live today', false], ['Next release B', true]] as const) {
      const button = frame(page, name).getByRole('button', { name: 'Reserve my seat' });
      await page.locator(`iframe[title="${name}: click through it"]`).scrollIntoViewIfNeeded(); // frames off screen don't animate
      await button.scrollIntoViewIfNeeded({ timeout: 10_000 });
      const box = (await button.boundingBox())!;
      await page.mouse.move(box.x + 10, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width + 60, box.y + 10, { steps: 5 });
      await page.mouse.up();
      const done = frame(page, name).getByRole('heading', { name: 'Seat reserved' });
      if (submits) await expect(done).toBeVisible();
      else await expect(done).toBeHidden();
    }
    // Clinic A: Confirm booking is off.
    await page.goto('/compare/cand-12');
    await page.getByRole('button', { name: 'Try it yourself' }).click();
    await page.getByRole('button', { name: /^Screen 4, Review the booking/ }).click();
    await expect(frame(page, 'Next release A').getByRole('button', { name: 'Confirm booking' })).toBeDisabled();
    await expect(frame(page, 'Live today').getByRole('button', { name: 'Confirm booking' })).toBeEnabled();
  });

  test('the start page’s phones are clickable where they stand', async ({ page }) => {
    await page.goto('/');
    const proof = page.getByRole('region', { name: /Two redesigns/ });
    const phone = (name: string) => proof.frameLocator(`iframe[title="${name}: click through it"]`);
    await phone('Live today').getByRole('button', { name: 'Place order' }).click();
    await expect(phone('Live today').getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
    await expect(phone('Next release A').getByRole('button', { name: 'Place order' })).toBeHidden();
    await phone('Next release C').getByRole('button', { name: 'Place order' }).click();
    await expect(phone('Next release C').getByRole('heading', { name: 'Order confirmed' })).toBeVisible();
  });

  test('the clinic and event websites click through to the end on the live version', async ({ page }) => {
    await page.goto('/');
    const live = (heading: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: heading }) }).frameLocator('iframe[title="Live today: click through it"]');
    const clinic = live('Clinic: book a visit');
    await clinic.getByRole('button', { name: 'Choose Dr. Okafor' }).click();
    await clinic.getByRole('button', { name: '2:15 PM' }).click();
    await clinic.getByLabel('Full name').fill('Ada');
    await clinic.getByLabel('Phone').fill('555');
    await clinic.getByRole('button', { name: 'Review booking' }).click();
    await expect(clinic.getByText('Tuesday, 2:15 PM')).toBeVisible();
    await clinic.getByRole('button', { name: 'Confirm booking' }).click();
    await expect(clinic.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
    const event = live('Event: reserve a seat');
    await event.getByRole('link', { name: 'Get a seat' }).click();
    await event.getByLabel('Full name').fill('Ada');
    await event.getByLabel('Email').fill('a@example.test');
    await event.getByRole('button', { name: 'Continue' }).click();
    await event.getByRole('button', { name: 'Reserve my seat' }).click();
    await expect(event.getByRole('heading', { name: 'Seat reserved' })).toBeVisible();
  });

  test('every change is numbered on both pictures and listed, and the missing button comes first', async ({ page }) => {
    await page.goto('/compare/cand-08');
    await page.getByRole('button', { name: 'Phone' }).click();
    await page.getByRole('button', { name: /^Screen 4, Review the order: \d+ changes/ }).click();
    const list = page.getByRole('region', { name: 'What changed on Review the order' });
    await expect(list.getByRole('button').first()).toContainText('Gone “Place order” button');
    await expect(page.locator('.pin-removed b')).toHaveText('1');
    await page.getByRole('button', { name: 'Previous screen' }).click();
    await expect(page.getByText('Screen 3 of 5: Enter your address')).toBeVisible();
    await page.getByRole('button', { name: 'Next screen' }).click();
    await list.getByRole('button').nth(1).click();
    await expect(page.locator('.pin-on b').first()).toHaveText('2');
    await page.getByRole('button', { name: 'Slide to compare' }).click();
    const slider = page.getByRole('slider', { name: /Slide between/ });
    await slider.focus();
    await page.keyboard.press('End');
    await expect(slider).toHaveValue('100');
  });

  test('a release that looks identical says so and still shows that the code changed', async ({ page }) => {
    await page.goto('/compare/cand-11');
    await expect(page.getByRole('button', { name: /Looks identical$/ })).toHaveCount(5);
    await expect(page.getByText('Nothing. Every pixel is the same.')).toBeVisible();
    await expect(page.getByText(/The code did change: HTML \+1 −1 lines/)).toBeVisible();
  });

  test('a screen nobody reached is never a picture', async ({ page }) => {
    await page.goto('/compare/cand-12');
    const flow = page.getByRole('list', { name: 'Screens, old above new' });
    await expect(flow.locator('img')).toHaveCount(9); // 5 old, 4 new
    await flow.getByRole('button', { name: /^Screen 5, .*Couldn’t get here/ }).click();
    await expect(page.getByText(/Next release A never gets to/)).toBeVisible();
  });

  test('the start page leads to a result in four named steps, with a way back at each', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Walk through the shop example/ }).click();
    await expect(page.getByRole('navigation', { name: 'Steps' }).getByText('See what changed')).toBeVisible();
    await page.getByRole('link', { name: /Next: see the code difference/ }).click();
    await expect(page.getByText('The difference doesn’t say').first()).toBeVisible();
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'What changed, screen by screen' })).toBeVisible();
    await page.goto('/compare/nope');
    await expect(page.getByRole('link', { name: /Choose an app/ })).toBeVisible();
  });
});
