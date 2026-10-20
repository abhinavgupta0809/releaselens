import type { FailureReason, Target, TargetFacts } from '@releaselens/contracts';
import type { Locator, Page } from 'playwright';

export function locatorFor(page: Page, target: Target): Locator {
  switch (target.by) {
    case 'role':
      return page.getByRole(target.role, { name: target.name, exact: target.exact });
    case 'label':
      return page.getByLabel(target.text, { exact: target.exact });
    case 'testId':
      return page.getByTestId(target.value);
  }
}

export const describeTarget = (target: Target): string =>
  target.by === 'role' ? `${target.role} "${target.name}"` : target.by === 'label' ? `field labelled "${target.text}"` : `test ID "${target.value}"`;

// Read-only inspection of the target after a failure. Nothing here moves
// focus, scrolls, clicks or changes the page.
export async function collectFacts(page: Page, target: Target): Promise<TargetFacts> {
  let matchCount: number;
  let hiddenMatchCount: number;
  if (target.by === 'role') {
    matchCount = await locatorFor(page, target).count();
    const all = await page.getByRole(target.role, { name: target.name, exact: target.exact, includeHidden: true }).count();
    hiddenMatchCount = all - matchCount;
  } else {
    const loc = locatorFor(page, target);
    const all = await loc.count();
    let visible = 0;
    for (let i = 0; i < all; i++) if (await loc.nth(i).isVisible()) visible++;
    matchCount = visible;
    hiddenMatchCount = all - visible;
  }

  if (matchCount !== 1) return { matchCount, hiddenMatchCount, visible: null, enabled: null, boundingBox: null };
  const loc = locatorFor(page, target);
  return {
    matchCount,
    hiddenMatchCount,
    visible: await loc.isVisible(),
    enabled: await loc.isEnabled({ timeout: 1_000 }).catch(() => null),
    boundingBox: await loc.boundingBox({ timeout: 1_000 }).catch(() => null),
  };
}

export function classifyTargetFailure(facts: TargetFacts, kind: 'action' | 'assertion'): FailureReason {
  if (kind === 'assertion') return 'assertion_timeout';
  if (facts.matchCount === 0) return facts.hiddenMatchCount > 0 ? 'target_hidden' : 'target_missing';
  if (facts.matchCount > 1) return 'target_ambiguous';
  if (facts.enabled === false) return 'target_disabled';
  return 'action_timeout';
}
