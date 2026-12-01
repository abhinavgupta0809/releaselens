import { describe, expect, test } from 'vitest';
import { applyRelease, pathMatches, unseenServer } from '../scripts/lib/unseen';
import { unseenCells, verdictOf } from '../scripts/lib/unseen-score';

describe('unseen releases', () => {
  test('edits, css and scripts go only where they should', () => {
    expect([pathMatches('*', '/x'), pathMatches('/review', '/review'), pathMatches('/review', '/cart'), pathMatches('^/orders', '/orders/1')]).toEqual([true, true, false, true]);
    const r = { id: 'u01', app: 'shop' as const, edits: [{ path: '/review', find: 'Place', replace: 'Send $& now' }, { path: '*', find: 'nope', replace: '' }], css: 'h1{}', scripts: [{ path: '/review', js: 'x()' }] };
    const page = '<style>a{}</style><body>Place</body>';
    expect(applyRelease(r, '/review', page)).toEqual({ html: '<style>a{}\nh1{}</style><body>Send $& now<script>x()</script>\n</body>', applied: [0] });
    expect(applyRelease(r, '/cart', page).html).toBe('<style>a{}\nh1{}</style><body>Place</body>');
  });
  test('the server serves live today with the edits made', async () => {
    const app = unseenServer({ id: 'u01', app: 'event', edits: [{ path: '/event', find: '</main>', replace: '<p>added</p></main>' }] });
    expect((await app.inject('/event')).body).toContain('<p>added</p>');
    await app.close();
  });
});

describe('unseen scoring', () => {
  test('an unclear answer is never right, and a changed answer is mixed', () => {
    expect(verdictOf(true, ['observed_regression', 'observed_regression'])).toBe('right');
    expect(verdictOf(true, ['no_detected_regression'])).toBe('missed');
    expect(verdictOf(false, ['observed_regression'])).toBe('false_alarm');
    expect(verdictOf(false, ['inconclusive'])).toBe('unclear');
    expect(verdictOf(false, [null])).toBe('unclear');
    expect(verdictOf(false, [])).toBe('unclear');
    expect(verdictOf(true, ['observed_regression', 'no_detected_regression'])).toBe('mixed');
  });
  test('labellers who disagree leave the check unscored', () => {
    const label = { id: 'u01', summary: '', why: '', labels: { keyboard: 'broken' as const } };
    expect(unseenCells(label, { labels: { keyboard: 'fine' } }, [], ['keyboard'])[0]).toMatchObject({ expected: true, second: false, agreed: false });
    expect(unseenCells(label, null, [], ['keyboard'])[0]!.agreed).toBe(true);
  });
});
