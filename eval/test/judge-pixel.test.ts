import { PNG } from 'pngjs';
import { describe, expect, test } from 'vitest';
import { answerSupported, claimsOf, contradicted, trimToLimits, type Verdict } from '../scripts/lib/judge-claims';
import { diffRatio } from '../scripts/lib/pixel';

const png = (w: number, h: number, dark: number) => {
  const p = new PNG({ width: w, height: h });
  p.data.fill(255);
  for (let i = 0; i < dark; i += 1) p.data.set([0, 0, 0, 255], i * 4);
  return PNG.sync.write(p);
};
describe('pixel comparison', () => {
  test('identical images differ by 0; a known number of changed pixels gives that share', () => {
    expect(diffRatio(png(100, 100, 0), png(100, 100, 0))).toBe(0);
    // A full block of rows, so no pixel is discounted as anti-aliasing.
    expect(diffRatio(png(100, 100, 0), png(100, 100, 3_000))).toBeCloseTo(0.3, 2);
    expect(diffRatio(png(100, 100, 0), png(50, 100, 0))).toBe(1);
  });
});

describe('judge claims', () => {
  const raw = { findings: [{ title: 'T', summary: 'S', observations: [{ text: 'A' }, { text: 'B' }], userImpact: { statement: 'I' } }] };
  const judged = (v: Record<string, Verdict>) => ({ claims: Object.entries(v).map(([id, verdict]) => ({ id, text: id, verdict, reason: '' })) });
  test('splits an answer into its own fields, and an unusable answer into none', () => {
    expect(claimsOf(raw).map((c) => c.id)).toEqual(['title', 'summary', 'observation_1', 'observation_2', 'impact']);
    for (const bad of [null, 'text', {}, { findings: [] }]) expect(claimsOf(bad)).toEqual([]);
  });
  test('an answer fails on any contradiction, an unsupported title or impact, or no claims at all', () => {
    const good = { title: 'supported', summary: 'not_verifiable', impact: 'supported' } as const;
    expect(answerSupported(judged(good))).toBe(true);
    expect(answerSupported(judged({ ...good, summary: 'contradicted' }))).toBe(false);
    expect(answerSupported(judged({ ...good, title: 'not_verifiable' }))).toBe(false);
    expect(answerSupported(judged({ ...good, impact: 'not_verifiable' }))).toBe(false);
    expect(answerSupported({ claims: [] })).toBe(false);
    expect(contradicted().map((c) => c.id)).toContain('impact');
  });
  test('trimming only shortens; it never turns junk into a valid answer', () => {
    expect(trimToLimits(raw)).toEqual(raw);
    expect(trimToLimits('junk')).toBe('junk');
  });
});
