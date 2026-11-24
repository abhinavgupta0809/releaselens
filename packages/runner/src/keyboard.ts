import type { FocusStop, KeyboardEvidence, Target } from '@releaselens/contracts';
import type { Locator, Page, Request } from 'playwright';

// Keyboard profile (decision 0007, BUILD_PLAN §8.3).
//
// Focus moves only through page.keyboard (real Tab key events) and activation
// only through Enter or Space. Everything else here is read-only inspection
// through public Playwright queries: which element matches :focus, its
// accessibility-tree role and name, its box, its checked state. No script is
// evaluated in the page and no element API that moves focus or clicks is used.

export const MAX_TAB_PRESSES = 80;

export type ActivationKey = 'Enter' | 'Space';
type Effect = NonNullable<KeyboardEvidence['activationEffect']>;

/** Roles the keyboard profile knows how to activate, and the key it uses. */
const ACTIVATION_KEY: Record<string, ActivationKey> = { button: 'Enter', link: 'Enter', checkbox: 'Space' };
const KNOWN_ROLES = ['button', 'link', 'checkbox', 'textbox'] as const;

const focused = (page: Page) => page.locator('*:focus').last();

/** Read-only: does the target element currently hold focus? */
async function targetHasFocus(page: Page, target: Locator): Promise<boolean> {
  return (await target.and(page.locator('*:focus')).count()) > 0;
}

// Read-only: Playwright's accessibility-tree role and name for the focused
// element. When nothing matches :focus, focus is on the document body or has
// left the page between tab cycles; that stop has no role or name.
async function readFocusStop(page: Page): Promise<{ hasFocus: boolean; role: string | null; name: string | null; fingerprint: string }> {
  if ((await page.locator('*:focus').count()) === 0) return { hasFocus: false, role: null, name: null, fingerprint: 'document' };
  const el = focused(page);
  let role: string | null = null;
  let name: string | null = null;
  try {
    const m = /^- ([a-z]+)(?: "((?:[^"\\]|\\.)*)")?/.exec((await el.ariaSnapshot({ depth: 1, timeout: 1_000 })).trim());
    if (m) {
      role = m[1]!;
      name = m[2] !== undefined ? m[2].replace(/\\(.)/g, '$1') : null;
    }
  } catch {
    // Unreadable stop: recorded with no role or name rather than guessed.
  }
  const box = await el.boundingBox({ timeout: 1_000 }).catch(() => null);
  const where = box ? `${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.width)},${Math.round(box.height)}` : 'nobox';
  return { hasFocus: true, role, name, fingerprint: `${role}|${name}|${where}` };
}

/**
 * Read-only: the role used to pick an activation key. A role target states it;
 * for label and test-ID targets, Playwright's role queries are intersected with the target.
 */
export async function roleOf(page: Page, target: Target, element: Locator): Promise<string | null> {
  if (target.by === 'role') return target.role;
  for (const role of KNOWN_ROLES) {
    if ((await element.and(page.getByRole(role)).count()) > 0) return role;
  }
  return null;
}

export const activationKeyFor = (role: string | null): ActivationKey | null => (role ? ACTIVATION_KEY[role] ?? null : null);

/**
 * Move focus to the target using only the Tab key, at most `maxPresses` times.
 * Tab order wraps, so forward traversal from any start covers the whole tab
 * order: it stops when the target holds focus, when focus comes back to its
 * first stop (everything reachable has been seen), or when the budget runs out.
 * Every stop is recorded as evidence.
 */
export async function traverseTo(page: Page, target: Locator, maxPresses = MAX_TAB_PRESSES): Promise<KeyboardEvidence> {
  const evidence: KeyboardEvidence = {
    direction: 'forward', maxPresses, focusSequence: [], reachedTarget: false,
    stoppedBy: 'budget', activationKey: null, activationEffect: null,
  };
  // Already focused, for example after a previous key action left focus there.
  if (await targetHasFocus(page, target)) {
    evidence.reachedTarget = true;
    evidence.stoppedBy = 'reached';
    return evidence;
  }
  let first: string | null = null;
  for (let i = 0; i < maxPresses; i++) {
    await page.keyboard.press('Tab');
    const isTarget = await targetHasFocus(page, target);
    const read = await readFocusStop(page);
    const stop: FocusStop = { key: 'Tab', role: read.role, name: read.name, hasFocus: read.hasFocus, isTarget };
    evidence.focusSequence.push(stop);
    if (isTarget) {
      evidence.reachedTarget = true;
      evidence.stoppedBy = 'reached';
      return evidence;
    }
    if (!read.hasFocus) continue; // Between cycles; not a stop to compare.
    if (first === null) first = read.fingerprint;
    else if (read.fingerprint === first) {
      evidence.stoppedBy = 'cycle';
      return evidence;
    }
  }
  return evidence;
}

/**
 * Press the activation key on the focused target and report what the page
 * did, observed read-only: a main-frame navigation, a change in the page's
 * accessibility tree, a checked-state change, or nothing within `windowMs`.
 */
export async function pressAndObserve(page: Page, target: Locator, key: ActivationKey, windowMs: number): Promise<Effect> {
  const snapshot = () => page.locator('body').ariaSnapshot({ timeout: 1_000 }).catch(() => null);
  const checked = () => target.isChecked({ timeout: 1_000 }).catch(() => null);
  const urlBefore = page.url();
  const treeBefore = await snapshot();
  const checkedBefore = key === 'Space' ? await checked() : null;

  let navigated = false;
  const onRequest = (req: Request) => {
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) navigated = true;
  };
  page.on('request', onRequest);
  try {
    await page.keyboard.press(key === 'Space' ? ' ' : 'Enter');
    const until = Date.now() + windowMs;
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
