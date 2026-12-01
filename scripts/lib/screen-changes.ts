// What looks different between the old and new version of one screen, measured in the browser: no AI, no labels,
// and nothing written by hand. Elements are paired by what they are and what they say, not by their code.
export type Box = { x: number; y: number; width: number; height: number };
export type Kind = 'page' | 'header' | 'region' | 'heading' | 'button' | 'link' | 'field' | 'picture' | 'text';
export type Item = {
  key: string; kind: Kind; name: string; text: string; box: Box; parents: string[];
  bg: string; color: string; border: string; radius: number; size: number; font: string; disabled: boolean;
};
export type Detail = { label: string; from?: string; to?: string; swatch?: boolean };
export type Change = { kind: 'added' | 'removed' | 'changed'; what: string; details: Detail[]; old: Box[]; next: Box[] };

/** Runs inside the page. */
export function readItems(): Item[] {
  const out: Item[] = [];
  const seen = new Map<string, number>();
  const ids = new Map<Element, string>();
  const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
  const opaque = (el: Element): string => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const bg = getComputedStyle(e).backgroundColor;
      if (!/^rgba\(.*, 0\)$/.test(bg)) return bg;
    }
    return 'rgb(255, 255, 255)';
  };
  const add = (el: Element, kind: Kind, name: string, text: string, key = `${kind}:${name}`) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    if (kind !== 'page' && (r.width < 2 || r.height < 2 || s.visibility === 'hidden')) return;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    const id = n === 1 ? key : `${key}#${n}`;
    ids.set(el, id);
    const parents: string[] = [];
    for (let p = el.parentElement; p; p = p.parentElement) if (ids.has(p)) parents.push(ids.get(p)!);
    out.push({
      key: id, kind, name, text, parents, box: { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) },
      bg: opaque(el), color: s.color, border: parseFloat(s.borderTopWidth) > 0 ? s.borderTopColor : 'none',
      radius: Math.min(parseFloat(s.borderTopLeftRadius) || 0, r.height / 2), size: parseFloat(s.fontSize),
      font: s.fontFamily.split(',')[0]!.replace(/["']/g, ''), disabled: (el as HTMLButtonElement).disabled === true,
    });
  };
  const near = (el: Element) => clean(el.closest('article, aside, li, section, main')?.querySelector('h2, h1, span')?.textContent) || 'Page';
  add(document.body, 'page', 'Page', '', 'page');
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    if (el.closest('[aria-hidden="true"]') && el.tagName.toLowerCase() !== 'svg') continue;
    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute('role');
    const text = clean((el as HTMLElement).innerText);
    const label = clean(el.getAttribute('aria-label'));
    if (tag === 'header') add(el, 'header', 'Page header', '', 'header');
    else if (tag === 'h1') add(el, 'heading', text, text, 'h1');
    else if (tag === 'h2') add(el, 'heading', text, text);
    else if (tag === 'button' || role === 'button') add(el, 'button', text, text, `button:${label || text}`);
    else if (tag === 'a') add(el, 'link', text, text);
    else if (tag === 'input' && (el as HTMLInputElement).type !== 'hidden') add(el, 'field', clean((el as HTMLInputElement).labels?.[0]?.textContent), '');
    else if (tag === 'svg') add(el, 'picture', near(el), '');
    else if (tag === 'article') add(el, 'region', clean(el.querySelector('h2')?.textContent), '', `card:${clean(el.querySelector('h2')?.textContent)}`);
    else if (tag === 'section' && el.classList.contains('summary')) add(el, 'region', 'Summary', '', 'summary');
    else if (['section', 'aside', 'ol', 'ul', 'nav'].includes(tag) && label) add(el, 'region', label, '');
    else if (tag === 'p' && text) add(el, 'text', text, text);
  }
  return out;
}

const hex = (c: string) => {
  const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c);
  return m ? `#${m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : c;
};
const NOUN: Record<Kind, string> = { page: 'Page background', header: 'Page header', region: '', heading: 'Heading', button: 'button', link: 'link', field: 'field', picture: 'picture', text: 'Text' };
const short = (s: string) => (s.length > 44 ? `${s.slice(0, 42).trimEnd()}…` : s);
export function describe(i: Item): string {
  switch (i.kind) {
    case 'page': case 'header': return NOUN[i.kind];
    case 'region': return i.key.startsWith('card:') ? `${i.name} card` : i.name;
    case 'heading': case 'text': return `${NOUN[i.kind]} “${short(i.name)}”`;
    case 'picture': return `${short(i.name)} picture`;
    default: return `“${short(i.name)}” ${NOUN[i.kind]}`;
  }
}

function details(a: Item, b: Item): Detail[] {
  const d: Detail[] = [];
  if (a.disabled !== b.disabled) d.push({ label: 'Greyed out', from: a.disabled ? 'yes' : 'no', to: b.disabled ? 'yes' : 'no' });
  if (a.text !== b.text && a.kind !== 'text') d.push({ label: 'Words', from: short(a.text), to: short(b.text) });
  const filled = ['page', 'header', 'region', 'button', 'picture', 'field'].includes(a.kind);
  if (filled && a.bg !== b.bg) d.push({ label: 'Colour', from: hex(a.bg), to: hex(b.bg), swatch: true });
  if (['button', 'header', 'heading', 'link'].includes(a.kind) && a.color !== b.color) d.push({ label: 'Text colour', from: hex(a.color), to: hex(b.color), swatch: true });
  if (filled && a.kind !== 'page' && a.kind !== 'header' && Math.abs(a.radius - b.radius) >= 4) d.push({ label: 'Corners', from: a.radius < 3 ? 'square' : a.radius >= a.box.height / 2 - 1 ? 'pill' : 'rounded', to: b.radius < 3 ? 'square' : b.radius >= b.box.height / 2 - 1 ? 'pill' : b.radius > a.radius ? 'rounder' : 'squarer' });
  if (['heading', 'button', 'link'].includes(a.kind) && (a.font !== b.font || Math.abs(a.size - b.size) >= 2)) d.push({ label: 'Lettering', from: `${a.font} ${Math.round(a.size)}px`, to: `${b.font} ${Math.round(b.size)}px` });
  if (a.kind !== 'page') {
    const big = (x: number, y: number) => Math.abs(x - y) > Math.max(12, x * 0.15);
    if (a.kind !== 'text' && a.kind !== 'heading' && (big(a.box.width, b.box.width) || big(a.box.height, b.box.height))) d.push({ label: 'Size', from: `${Math.round(a.box.width)}×${Math.round(a.box.height)}`, to: `${Math.round(b.box.width)}×${Math.round(b.box.height)}` });
    const move = Math.round(Math.hypot(a.box.x - b.box.x, a.box.y - b.box.y));
    if (move >= 24) d.push({ label: 'Moved', to: `${move} px` });
  }
  return d;
}

const WEIGHT: Record<Kind, number> = { button: 9, field: 8, region: 7, header: 6, page: 5, heading: 4, picture: 3, link: 3, text: 1 };
const visibleIn = (i: Item, view: { width: number; height: number }) => i.kind === 'page' || (i.box.x < view.width && i.box.y < view.height && i.box.x + i.box.width > 0 && i.box.y + i.box.height > 0);

/** Biggest first. `view` drops anything below the fold of both pictures, so every mark has something to point at. */
export function screenChanges(old: Item[], next: Item[], view: { width: number; height: number }): Change[] {
  const before = new Map(old.map((i) => [i.key, i]));
  const after = new Map(next.map((i) => [i.key, i]));
  const gone = new Set(old.filter((i) => !after.has(i.key)).map((i) => i.key));
  const fresh = new Set(next.filter((i) => !before.has(i.key)).map((i) => i.key));
  const found: (Change & { weight: number; group: string })[] = [];
  for (const i of old) {
    if (gone.has(i.key) && visibleIn(i, view) && !i.parents.some((p) => gone.has(p))) found.push({ kind: 'removed', what: describe(i), details: [], old: [i.box], next: [], weight: (i.kind === 'text' ? 3 : 20 + WEIGHT[i.kind]), group: i.key });
  }
  for (const i of next) {
    if (!visibleIn(i, view)) continue;
    const was = before.get(i.key);
    if (!was) {
      if (!i.parents.some((p) => fresh.has(p))) found.push({ kind: 'added', what: describe(i), details: [], old: [], next: [i.box], weight: (i.kind === 'text' || i.kind === 'picture' ? 8 : 10 + WEIGHT[i.kind]), group: i.key });
      continue;
    }
    const d = details(was, i);
    // Where something sits is only worth a mark when that is all that changed and it isn't just pushed by its neighbours.
    const real = d.filter((x) => x.label !== 'Moved' && x.label !== 'Size');
    if (real.length === 0 && (i.kind !== 'button' || d.length === 0)) continue;
    const boxes = (x: Item) => (x.kind === 'page' ? [] : [x.box]);
    found.push({ kind: 'changed', what: describe(i), details: d, old: boxes(was), next: boxes(i), weight: WEIGHT[i.kind] + real.length, group: `${i.kind}|${real.length ? JSON.stringify(real.filter((x) => x.label !== 'Words')) : d.map((x) => x.label).join()}|${real.some((x) => x.label === 'Words') ? i.key : ''}` });
  }
  // The same change on several things is one change.
  const merged = new Map<string, (typeof found)[number] & { names: string[] }>();
  for (const f of found) {
    const id = `${f.kind}|${f.group}`;
    const m = merged.get(id);
    if (!m) merged.set(id, { ...f, names: [f.what] });
    else {
      m.names.push(f.what);
      m.old = [...m.old, ...f.old];
      m.next = [...m.next, ...f.next];
      m.details = m.details.filter((x) => x.label !== 'Moved' && x.label !== 'Size');
      if (m.details.length === 0) m.details = [{ label: 'Moved or resized' }];
    }
  }
  return [...merged.values()].sort((a, b) => b.weight - a.weight).map(({ weight: _w, group: _g, names, ...c }) => ({ ...c, what: names.length === 1 ? names[0]! : joinNames(names) }));
}

function joinNames(names: string[]): string {
  const unique = [...new Set(names)];
  return unique.length <= 2 ? (unique.length === names.length ? unique.join(' and ') : `${unique.join(' and ')} (${names.length})`) : `${unique[0]}, ${unique[1]} and ${unique.length - 2} more`;
}
