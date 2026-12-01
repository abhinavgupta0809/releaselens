import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Browser, chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { doublePress } from '../src/double-press';

// Decision 0017, on small pages of its own: what counts as sent twice.
let browser: Browser;
let server: Server;
let origin: string;
let body = '';
beforeAll(async () => {
  browser = await chromium.launch();
  server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(req.url === '/' ? body : 'ok');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await browser.close();
  server.close();
});

async function press(html: string) {
  body = html;
  const page = await browser.newPage();
  await page.goto(origin);
  const result = await doublePress(page, page.locator('#b'));
  await page.close();
  return result;
}

describe('doublePress', () => {
  test('a background request with no guard is sent twice', async () => {
    expect(await press(`<button id="b" onclick="fetch('/pay',{method:'POST'})">Pay</button>`)).toEqual({ sent: 2, method: 'POST', path: '/pay' });
  });
  test('a guarded one is sent once', async () => {
    expect((await press(`<button id="b" onclick="if(this.x)return;this.x=1;fetch('/pay',{method:'POST'})">Pay</button>`)).sent).toBe(1);
  });
  test('a button that disables itself is sent once', async () => {
    expect((await press(`<button id="b" onclick="this.disabled=true;fetch('/pay',{method:'POST'})">Pay</button>`)).sent).toBe(1);
  });
  test('two different requests, or reading twice, is not the same request twice', async () => {
    expect((await press(`<button id="b" onclick="this.n=(this.n||0)+1;fetch('/pay/'+this.n,{method:'POST'})">Pay</button>`)).sent).toBe(1);
    expect(await press(`<button id="b" onclick="fetch('/read')">Read</button>`)).toEqual({ sent: 0, method: null, path: null });
  });
});
