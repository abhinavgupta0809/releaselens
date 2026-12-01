import type { DoublePress } from '@releaselens/contracts';
import type { Locator, Page, Request } from 'playwright';

// Double-press probe (decision 0017). A shaky hand or an impatient click presses a control twice. Real mouse input only.
// It counts what the browser sent, so it sees a request sent twice; it can't see whether a server ignores the second.

const SETTLE_MS = 800;

export async function doublePress(page: Page, target: Locator): Promise<DoublePress> {
  const sent = new Map<string, { method: string; path: string; count: number }>();
  const onRequest = (r: Request) => {
    const method = r.method();
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return;
    const path = new URL(r.url()).pathname;
    const key = `${method} ${r.url()}`;
    sent.set(key, { method, path, count: (sent.get(key)?.count ?? 0) + 1 });
  };
  page.on('request', onRequest);
  try {
    await target.dblclick();
    await page.waitForTimeout(SETTLE_MS);
  } finally {
    page.off('request', onRequest);
  }
  const most = [...sent.values()].sort((a, b) => b.count - a.count)[0];
  return most ? { sent: most.count, method: most.method, path: most.path } : { sent: 0, method: null, path: null };
}
