import type { PointerCancellation } from '@releaselens/contracts';
import type { Locator, Page } from 'playwright';
import { observeEffect } from './observe';

// Pointer-cancellation probe (WCAG 2.2 SC 2.5.2, decision 0009).
//
// Real mouse input only (page.mouse: move, down, move, up). The control is
// pressed at its centre, the pointer slides 40 px off it, and the button is
// released there. For a control that acts on the up-event inside it (a native
// button or link), that does nothing. No script runs in the page and no
// element API that clicks, focuses or dispatches events is used.

export const SLIDE_OFF_PX = 40;

type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

/** A release point SLIDE_OFF_PX outside the box and inside the viewport: right, left, below, above. Null if none fits. */
export function chooseReleasePoint(box: Box, viewport: { width: number; height: number }): Point | null {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const options: Point[] = [
    { x: box.x + box.width + SLIDE_OFF_PX, y: cy },
    { x: box.x - SLIDE_OFF_PX, y: cy },
    { x: cx, y: box.y + box.height + SLIDE_OFF_PX },
    { x: cx, y: box.y - SLIDE_OFF_PX },
  ];
  const inside = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < viewport.width && p.y < viewport.height;
  const round = (p: Point) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 });
  const found = options.find(inside);
  return found ? round(found) : null;
}

const PRESS_WINDOW_MS = 700;

/**
 * Press, slide off, release, observed in two phases: press-and-slide (before
 * release), then the release outside the control. The "before" snapshot is
 * taken with the pointer already resting at the release point, so a hover
 * effect on the control (a tooltip that appears and goes again) is not read
 * as the press acting. An effect that starts more than PRESS_WINDOW_MS after
 * the press is attributed to the release. Returns null when the control has
 * no box or no release point fits.
 */
export async function slideOffProbe(page: Page, target: Locator, windowMs: number): Promise<PointerCancellation | null> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const viewport = page.viewportSize();
  if (!box || !viewport) return null;
  const releasedAt = chooseReleasePoint(box, viewport);
  if (!releasedAt) return null;
  const pressedAt = { x: Math.round((box.x + box.width / 2) * 100) / 100, y: Math.round((box.y + box.height / 2) * 100) / 100 };

  await page.mouse.move(releasedAt.x, releasedAt.y);
  const onPress = await observeEffect(page, target, async () => {
    await page.mouse.move(pressedAt.x, pressedAt.y, { steps: 4 });
    await page.mouse.down();
    await page.mouse.move(releasedAt.x, releasedAt.y, { steps: 8 });
  }, { windowMs: Math.min(windowMs, PRESS_WINDOW_MS), watchChecked: true });
  if (onPress !== 'none') {
    await page.mouse.up().catch(() => undefined); // release the button; the result is already recorded
    return { pressedAt, releasedAt, effect: onPress, actedOn: 'press' };
  }
  const onRelease = await observeEffect(page, target, () => page.mouse.up(), { windowMs, watchChecked: true });
  return onRelease === 'none'
    ? { pressedAt, releasedAt, effect: 'none' }
    : { pressedAt, releasedAt, effect: onRelease, actedOn: 'release_outside' };
}
