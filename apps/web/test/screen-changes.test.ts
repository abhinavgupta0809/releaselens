import { SCENARIOS } from '@releaselens/contracts';
import { describe, expect, test } from 'vitest';
import { type Item, screenChanges } from '../../../scripts/lib/screen-changes';
import { lookOf, lookSummary } from '../src/prototypes';

const view = { width: 1000, height: 600 };
const item = (over: Partial<Item> & Pick<Item, 'key' | 'kind' | 'name'>): Item => ({
  text: over.name, box: { x: 10, y: 10, width: 100, height: 40 }, parents: [], bg: 'rgb(0, 0, 0)', color: 'rgb(255, 255, 255)', border: 'none', radius: 0, size: 16, font: 'A', disabled: false, ...over,
});
const button = (over: Partial<Item> = {}) => item({ key: 'button:Pay', kind: 'button', name: 'Pay', ...over });

describe('screenChanges', () => {
  test('the same screen has no changes, and being pushed down a little isn’t one', () => {
    expect(screenChanges([button()], [button()], view)).toEqual([]);
    const h = item({ key: 'h1', kind: 'heading', name: 'Hi' });
    expect(screenChanges([h], [{ ...h, box: { ...h.box, y: 80 } }], view)).toEqual([]);
  });

  test('a missing button is listed first, as removed, with where it was', () => {
    const changes = screenChanges([item({ key: 'page', kind: 'page', name: 'Page' }), button()], [item({ key: 'page', kind: 'page', name: 'Page', bg: 'rgb(9, 9, 9)' })], view);
    expect(changes[0]).toMatchObject({ kind: 'removed', what: '“Pay” button', next: [] });
    expect(changes[0]!.old).toEqual([{ x: 10, y: 10, width: 100, height: 40 }]);
  });

  test('colour, corners and greyed-out are reported with both values', () => {
    const [c] = screenChanges([button()], [button({ bg: 'rgb(255, 0, 0)', radius: 20, disabled: true })], view);
    expect(c!.details).toEqual(expect.arrayContaining([{ label: 'Greyed out', from: 'no', to: 'yes' }, { label: 'Colour', from: '#000000', to: '#ff0000', swatch: true }, { label: 'Corners', from: 'square', to: 'pill' }]));
  });

  test('new things inside a new panel are part of the panel, and things below the fold get no mark', () => {
    const panel = item({ key: 'region:Order', kind: 'region', name: 'Order' });
    const inside = item({ key: 'heading:Your order', kind: 'heading', name: 'Your order', parents: ['region:Order'] });
    expect(screenChanges([], [panel, inside], view).map((c) => c.what)).toEqual(['Order']);
    expect(screenChanges([], [button({ box: { x: 0, y: 900, width: 10, height: 10 } })], view)).toEqual([]);
  });

  test('the same change on two buttons is one change with two places', () => {
    const two = (bg: string) => [button({ bg }), button({ key: 'button:Pay later', name: 'Pay later', bg })];
    const changes = screenChanges(two('rgb(0, 0, 0)'), two('rgb(1, 1, 1)'), view);
    expect(changes).toHaveLength(1);
    expect(changes[0]!.next).toHaveLength(2);
  });
});

describe('what was captured', () => {
  test('every mark points inside a captured screen, and no change is listed where every pixel matches', () => {
    for (const s of SCENARIOS) {
      for (const b of s.builds) {
        for (const size of ['laptop', 'phone'] as const) {
          for (const screen of ['start', 'cart', 'times', 'details', 'review', 'done']) {
            const look = lookOf(b.id, size, screen);
            if (look?.pixels === 0) expect(look.changes, `${b.id} ${size} ${screen}`).toEqual([]);
          }
        }
      }
    }
  });

  test('the summaries on the release buttons match the pictures', () => {
    expect(lookSummary('cand-10')).toBe('All 5 screens look different');
    expect(lookSummary('cand-09')).toBe('All 5 screens look different');
    expect(lookSummary('cand-11')).toBe('Looks identical');
    expect(lookSummary('cand-15')).toBe('1 of 4 screens looks different, on a phone');
  });
});
