import { MAX_TREE_CHARS, type AccessibilityTree } from '@releaselens/contracts';
import type { Page } from 'playwright';

export const TYPED_VALUE = '[typed value]';

/** Replaces every value the flow typed (longest first) so it never reaches a saved manifest. */
export function redactTypedValues(text: string, typed: string[]): string {
  return [...new Set(typed.filter((v) => v.length > 0))]
    .sort((a, b) => b.length - a.length)
    .reduce((out, v) => out.split(v).join(TYPED_VALUE), text);
}

/**
 * Read-only: Playwright's accessibility-tree snapshot of the page body (role,
 * name, text), as at a checkpoint (decision 0010). No script runs in the page.
 * Values the flow typed are replaced before the snapshot is kept: a page that
 * echoes them ("Ship to: …") or a field that shows them must not put them in
 * the manifest. Undefined when it can't be read; never guessed.
 */
export async function captureAccessibilityTree(page: Page, typed: string[]): Promise<AccessibilityTree | undefined> {
  try {
    const snapshot = redactTypedValues(await page.locator('body').ariaSnapshot({ timeout: 2_000 }), typed);
    return snapshot.length > MAX_TREE_CHARS
      ? { snapshot: snapshot.slice(0, MAX_TREE_CHARS), truncated: true }
      : { snapshot, truncated: false };
  } catch {
    return undefined;
  }
}
