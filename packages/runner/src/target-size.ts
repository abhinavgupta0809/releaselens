import type { TargetSize } from '@releaselens/contracts';
import type { Locator, Page } from 'playwright';

// WCAG 2.2 SC 2.5.8 Target Size (Minimum), AA: a pointer target is at least
// 24×24 CSS px, unless (spacing exception) a 24 px diameter circle centred on
// its bounding box intersects no other target and no other undersized
// target's circle. The inline, user-agent-control, equivalent and essential
// exceptions need human judgement and are listed as not evaluated.
//
// This is a measurement recorded as evidence. It never fails a step and it is
// not a conformance claim: it covers only targets the flow acted on.

export const MIN_TARGET_PX = 24;
const RADIUS = MIN_TARGET_PX / 2;
const MAX_OTHER_TARGETS = 300;

// Elements treated as other pointer targets for the spacing check.
const TARGET_SELECTOR = [
  'a[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea', 'summary',
  '[role="button"]', '[role="link"]', '[role="checkbox"]', '[role="radio"]', '[role="switch"]', '[role="tab"]',
  '[role="menuitem"]', '[tabindex]:not([tabindex="-1"])',
].join(', ');

export type Box = { x: number; y: number; width: number; height: number };

const undersized = (b: Box) => b.width < MIN_TARGET_PX || b.height < MIN_TARGET_PX;
const centre = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const sameBox = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;

/** Does a circle of radius r at c intersect box b? (Touching does not count.) */
function circleHitsBox(c: { x: number; y: number }, r: number, b: Box): boolean {
  const nx = Math.max(b.x, Math.min(c.x, b.x + b.width));
  const ny = Math.max(b.y, Math.min(c.y, b.y + b.height));
  return (c.x - nx) ** 2 + (c.y - ny) ** 2 < r * r;
}

/** Pure geometry for SC 2.5.8, unit-tested on its own. */
export function assessTargetSize(target: Box, others: Box[]): TargetSize {
  const below = undersized(target);
  let spacing: TargetSize['spacing'] = null;
  if (below) {
    const c = centre(target);
    const overlaps = others.some((o) => {
      if (sameBox(o, target) || o.width === 0 || o.height === 0) return false;
      if (circleHitsBox(c, RADIUS, o)) return true;
      if (!undersized(o)) return false;
      const oc = centre(o);
      return (c.x - oc.x) ** 2 + (c.y - oc.y) ** 2 < (2 * RADIUS) ** 2; // the two 24 px circles intersect
    });
    spacing = overlaps ? 'overlaps' : 'clear';
  }
  return {
    width: Math.round(target.width * 100) / 100,
    height: Math.round(target.height * 100) / 100,
    minimumCssPx: MIN_TARGET_PX,
    belowMinimum: below,
    spacing,
    exceptionsNotEvaluated: ['inline', 'user_agent_control', 'equivalent', 'essential'],
  };
}

/** Read-only measurement of the acted-on target; undefined when it cannot be measured. */
export async function measureTargetSize(page: Page, target: Locator): Promise<TargetSize | undefined> {
  try {
    const box = await target.boundingBox({ timeout: 1_000 });
    if (!box) return undefined;
    let others: Box[] = [];
    if (undersized(box)) {
      const candidates = (await page.locator(TARGET_SELECTOR).all()).slice(0, MAX_OTHER_TARGETS);
      const boxes = await Promise.all(candidates.map((l) => l.boundingBox({ timeout: 500 }).catch(() => null)));
      others = boxes.filter((b): b is Box => b !== null);
    }
    return assessTargetSize(box, others);
  } catch {
    return undefined; // A measurement that could not be taken is absent, never guessed.
  }
}
