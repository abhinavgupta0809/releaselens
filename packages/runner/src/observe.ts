import type { Locator, Page, Request } from 'playwright';

export type Effect = 'navigation' | 'content_change' | 'state_change' | 'none';

/**
 * Runs a real input action and reports what the page did, observed read-only:
 * a main-frame navigation, a change in the page's accessibility tree, a
 * checked-state change of `target`, or nothing within `windowMs`. Used by the
 * keyboard profile (decision 0007) and the pointer-cancellation probe (0009).
 */
export async function observeEffect(
  page: Page,
  target: Locator,
  act: () => Promise<void>,
  opts: { windowMs: number; watchChecked: boolean },
): Promise<Effect> {
  const snapshot = () => page.locator('body').ariaSnapshot({ timeout: 1_000 }).catch(() => null);
  const checked = () => target.isChecked({ timeout: 1_000 }).catch(() => null);
  const urlBefore = page.url();
  const treeBefore = await snapshot();
  const checkedBefore = opts.watchChecked ? await checked() : null;

  let navigated = false;
  const onRequest = (req: Request) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) navigated = true;
  };
  page.on('request', onRequest);
  try {
    await act();
    const until = Date.now() + opts.windowMs;
    for (;;) {
      if (navigated || page.url() !== urlBefore) return 'navigation';
      if (checkedBefore !== null && (await checked()) !== checkedBefore) return 'state_change';
      const tree = await snapshot();
      if (navigated) return 'navigation';
      if (tree !== null && treeBefore !== null && tree !== treeBefore) return 'content_change';
      if (Date.now() >= until) return 'none';
      await new Promise((r) => setTimeout(r, 100));
    }
  } finally {
    page.off('request', onRequest);
  }
}
