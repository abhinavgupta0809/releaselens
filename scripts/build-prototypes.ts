// Builds the clickable prototypes: apps/web/public/prototypes/<version>/<screen>.html
// Each page is the demo store's own HTML and CSS for that version, with its forms and links pointed at the next
// page, so the buttons (and any planted problem) are the real ones and no server is needed.
// Simplifications: adding the same product twice still shows one, and a page only exists if the app serves it.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type BuildId, SCENARIOS, type ScenarioId } from '@releaselens/contracts';
import { buildStoreServer } from '@releaselens/demo-store';

const out = resolve(import.meta.dirname, '../apps/web/public/prototypes');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Tells the page around it which screen is showing, and repeats what the visitor typed on the review screen.
writeFileSync(resolve(out, 'prototype.js'), `(function () {
  var me = document.currentScript;
  var typed = new URLSearchParams(location.search);
  var defaults = { fullName: 'Ada Testperson', address: '1 Synthetic Way', phone: '555-0100', email: 'ada@example.test' };
  if (me.dataset.screen === 'review') {
    var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) {
      for (var key in defaults) {
        var value = typed.get(key);
        if (value) n.nodeValue = n.nodeValue.split(defaults[key]).join(value);
      }
    }
  }
  parent.postMessage({ releaselens: 'screen', version: me.dataset.version, screen: me.dataset.screen }, '*');
})();
`);

type Call = [method: 'GET' | 'POST', url: string, payload?: Record<string, string>];
type PageDef = { file: string; screen: string; calls: Call[]; form: (action: string, block: string) => string; link: (href: string) => string };
const value = (block: string, name: string) => new RegExp(`name="${name}" value="([^"]*)"`).exec(block)?.[1] ?? '';
const person = { fullName: 'Ada Testperson' };

function shopPages(build: BuildId): PageDef[] {
  const carts: Record<string, string[]> = { none: [], bag: ['canvas-bag'], mug: ['ceramic-mug'], both: ['canvas-bag', 'ceramic-mug'] };
  const withItem = (state: string, id: string) => {
    const items = new Set([...carts[state]!, id]);
    return items.size === 2 ? 'both' : items.has('canvas-bag') ? 'bag' : 'mug';
  };
  const start = (state: string) => (state === 'none' ? 'start' : `start-${state}`);
  return Object.entries(carts).flatMap(([state, items]) => {
    const add: Call[] = items.map((productId) => ['POST', '/cart/items', { productId }]);
    const ship: Call = ['POST', '/checkout/review', { ...person, address: '1 Synthetic Way' }];
    const common = {
      link: (href: string) => (href === '/cart' ? `cart-${state}` : start(state)),
      form: (action: string, block: string) =>
        (action === '/cart/items' ? start(withItem(state, value(block, 'productId'))) : action === '/checkout' ? `details-${state}` : action === '/checkout/review' ? `review-${state}` : 'done'),
    };
    const pages: PageDef[] = [
      { file: start(state), screen: 'start', calls: [...add, ['GET', '/products']], ...common },
      { file: `cart-${state}`, screen: 'cart', calls: [...add, ['GET', '/cart']], ...common },
    ];
    if (items.length) {
      pages.push({ file: `details-${state}`, screen: 'details', calls: [...add, ['GET', '/checkout']], ...common });
      pages.push({ file: `review-${state}`, screen: 'review', calls: [...add, ship, ['GET', '/review']], ...common });
    }
    if (state === 'bag') pages.push({ file: 'done', screen: 'done', calls: [...add, ship, ['POST', '/orders'], ['GET', '/confirmation']], form: common.form, link: (href) => (href === '/cart' ? 'cart-none' : 'start') });
    if (state === 'bag' && build === 'cand-21') pages.push({ file: 'done-twice', screen: 'done', calls: [...add, ship, ['POST', '/orders'], ['POST', '/orders'], ['GET', '/confirmation']], form: common.form, link: (href) => (href === '/cart' ? 'cart-none' : 'start') });
    return pages;
  });
}

function clinicPages(): PageDef[] {
  const doctors = ['rivera', 'okafor'];
  const slots = ['0900', '1030', '1415'];
  const details = { ...person, phone: '555-0100' };
  const pick = (d: string): Call => ['POST', '/clinic/doctor', { doctorId: d }];
  const slot = (s: string): Call => ['POST', '/clinic/slot', { slotId: s }];
  const nav = (d: string, s: string) => ({
    link: () => 'start',
    form: (action: string, block: string) =>
      (action === '/clinic/doctor' ? `times-${value(block, 'doctorId')}` : action === '/clinic/slot' ? `details-${d}-${value(block, 'slotId')}` : action === '/clinic/details' ? `review-${d}-${s}` : 'done'),
  });
  return [
    { file: 'start', screen: 'start', calls: [['GET', '/clinic']], ...nav('', '') },
    ...doctors.map((d): PageDef => ({ file: `times-${d}`, screen: 'times', calls: [pick(d), ['GET', '/clinic/times']], ...nav(d, '') })),
    ...doctors.flatMap((d) => slots.flatMap((s): PageDef[] => [
      { file: `details-${d}-${s}`, screen: 'details', calls: [pick(d), slot(s), ['GET', '/clinic/details']], ...nav(d, s) },
      { file: `review-${d}-${s}`, screen: 'review', calls: [pick(d), slot(s), ['POST', '/clinic/details', details], ['GET', '/clinic/review']], ...nav(d, s) },
    ])),
    { file: 'done', screen: 'done', calls: [pick('rivera'), slot('1030'), ['POST', '/clinic/details', details], ['POST', '/clinic/book'], ['GET', '/clinic/done']], ...nav('', '') },
  ];
}

function eventPages(): PageDef[] {
  const post: Call = ['POST', '/event/details', { ...person, email: 'ada@example.test' }];
  const nav = { link: (href: string) => (href === '/event/register' ? 'details' : 'start'), form: (action: string) => (action === '/event/details' ? 'review' : 'done') };
  return [
    { file: 'start', screen: 'start', calls: [['GET', '/event']], ...nav },
    { file: 'details', screen: 'details', calls: [['GET', '/event/register']], ...nav },
    { file: 'review', screen: 'review', calls: [post, ['GET', '/event/review']], ...nav },
    { file: 'done', screen: 'done', calls: [post, ['POST', '/event/reserve'], ['GET', '/event/done']], ...nav },
  ];
}
const PAGES: Record<ScenarioId, (build: BuildId) => PageDef[]> = { shop: shopPages, clinic: clinicPages, event: eventPages };

async function build(version: string, buildId: BuildId, app: ScenarioId): Promise<number> {
  const dir = resolve(out, version);
  mkdirSync(dir, { recursive: true });
  const pages = PAGES[app](buildId);
  for (const p of pages) {
    const store = buildStoreServer(buildId === 'baseline' ? { role: 'baseline', initialBuild: buildId } : { role: 'candidate', initialBuild: buildId });
    const { sessionId, cookieName } = (await store.inject({ method: 'POST', url: '/__fixture/sessions' })).json();
    let html = '';
    for (const [method, url, payload] of p.calls) {
      const res = await store.inject({ method, url, payload, headers: { cookie: `${cookieName}=${sessionId}` } });
      if (method === 'GET' && res.statusCode !== 200) throw new Error(`${version} ${p.file}: ${url} returned ${res.statusCode}`);
      html = res.body;
    }
    await store.close();
    html = html
      .replace(/<form (class="\w+" )?method="\w+" action="([^"]*)">([\s\S]*?)<\/form>/g, (_m, cls: string | undefined, action: string, block: string) => `<form ${cls ?? ''}method="get" action="${p.form(action, block)}.html">${block}</form>`)
      .replace(/<a ([^>]*?)href="([^"]*)"/g, (_m, before: string, href: string) => `<a ${before}href="${p.link(href)}.html"`)
      // No server here: the planted release's background order becomes a short wait that counts presses.
      .replace(/onsubmit="event\.preventDefault\(\);fetch[^"]*"/, `onsubmit="event.preventDefault();var d=this;d.n=(d.n||0)+1;clearTimeout(d.t);d.t=setTimeout(function(){location.href=d.n>1?'done-twice.html':'done.html'},500)"`)
      .replace('</body>', `<script src="../prototype.js" data-version="${version}" data-screen="${p.screen}"></script>\n</body>`);
    if (/(?:href|action)="\//.test(html)) throw new Error(`${version} ${p.file} still points at a server path`);
    writeFileSync(resolve(dir, `${p.file}.html`), html);
  }
  return pages.length;
}

let total = 0;
for (const s of SCENARIOS) {
  total += await build(`${s.id}-live`, 'baseline', s.id);
  for (const b of s.builds) total += await build(b.id, b.id, s.id);
}
console.log(`Built ${total} pages in apps/web/public/prototypes.`);
