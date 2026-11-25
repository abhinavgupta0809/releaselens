import { describe, expect, test } from 'vitest';
import { diffAccessibilityTree, describeTreeChange } from '../src/index';

// Accessibility-tree diff (handoff task 3, decision 0010): what the browser exposes to
// assistive technology at the same checkpoint, old vs new. Evidence, never pass/fail.

const base = `- banner:
  - link "Demo Store":
    - /url: /products
  - navigation:
    - link "View cart"
- main:
  - heading "Review your order" [level=1]
  - list:
    - listitem: Canvas Bag × 1 — $24.00
  - button "Place order"`;

describe('diffAccessibilityTree', () => {
  test('identical trees have no change', () => {
    expect(diffAccessibilityTree(base, base)).toEqual({ removed: [], added: [], nameLost: [], roleChanged: [], structureLost: [] });
  });

  test('a link that loses its name and a list that becomes plain text are reported by kind', () => {
    const cand = base
      .replace('  - link "Demo Store":', '  - link:')
      .replace('  - list:\n    - listitem: Canvas Bag × 1 — $24.00', '  - text: Canvas Bag × 1 — $24.00');
    const d = diffAccessibilityTree(base, cand);
    expect(d.nameLost).toEqual([{ role: 'link', name: 'Demo Store' }]);
    expect(d.structureLost).toEqual(['list', 'listitem']);
    expect(d.removed).toContain('link "Demo Store":');
    expect(d.added).toContain('link:');
  });

  test('a role change keeps the name and reports both roles', () => {
    const cand = base.replace('  - button "Place order"', '  - generic "Place order"');
    expect(diffAccessibilityTree(base, cand).roleChanged).toEqual([{ name: 'Place order', from: 'button', to: 'generic' }]);
  });

  test('/url lines and indentation-only differences are not changes', () => {
    const cand = base.replace('    - /url: /products', '    - /url: /products?x=1').replace(/^ {2}/gm, '    ');
    expect(diffAccessibilityTree(base, cand)).toMatchObject({ removed: [], added: [] });
  });
});

describe('describeTreeChange (plain English, never "accessible")', () => {
  test('names what changed and says what this is not', () => {
    const cand = base.replace('  - link "Demo Store":', '  - link:').replace('  - list:\n    - listitem: Canvas Bag × 1 — $24.00', '  - text: Canvas Bag × 1 — $24.00');
    const text = describeTreeChange(diffAccessibilityTree(base, cand), 'Order ready for submission');
    expect(text.headline).toBe('At "Order ready for submission", what the new version tells assistive technology changed.');
    expect(text.points).toEqual([
      'The link "Demo Store" no longer has a name, so a screen reader would announce it only as "link".',
      'A list was removed: its items are now plain text, so a screen reader no longer announces a list or how many items it has.',
    ]);
    expect(text.caveat).toMatch(/not a screen-reader test/);
    expect(JSON.stringify(text)).not.toMatch(/\baccessible\b|\bsafe\b|conform|compliant/i);
  });

  test('no change gets a neutral line, not a pass', () => {
    const text = describeTreeChange(diffAccessibilityTree(base, base), 'Order ready for submission');
    expect(text.headline).toBe('At "Order ready for submission", what each version tells assistive technology is the same.');
    expect(text.points).toEqual([]);
  });
});
