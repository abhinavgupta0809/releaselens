import { describe, expect, test } from 'vitest';
import { bootstrapMean, passAtK, passHatK } from '../scripts/lib/kpass';

describe('pass@k and pass^k', () => {
  test('hand-worked values for 5 tries', () => {
    // 4 of 5 pass. k=3: of 10 triples, C(4,3)=4 are all passes, and none is all failures.
    expect(passHatK(5, 4, 3)).toBeCloseTo(4 / 10, 12);
    expect(passAtK(5, 4, 3)).toBe(1);
    // 1 of 5 passes. k=3: C(4,3)=4 triples miss it, so 6 of 10 contain it.
    expect(passAtK(5, 1, 3)).toBeCloseTo(6 / 10, 12);
    expect(passHatK(5, 1, 3)).toBe(0);
    // 3 of 5 pass, k=2: C(2,2)=1 pair fails twice, C(3,2)=3 pairs pass twice, of 10.
    expect(passAtK(5, 3, 2)).toBeCloseTo(9 / 10, 12);
    expect(passHatK(5, 3, 2)).toBeCloseTo(3 / 10, 12);
  });

  test('k = 1 is the pass rate for both; k = n is any / all', () => {
    for (let c = 0; c <= 5; c += 1) {
      expect(passAtK(5, c, 1)).toBeCloseTo(c / 5, 12);
      expect(passHatK(5, c, 1)).toBeCloseTo(c / 5, 12);
      expect(passAtK(5, c, 5)).toBe(c > 0 ? 1 : 0);
      expect(passHatK(5, c, 5)).toBe(c === 5 ? 1 : 0);
    }
  });

  test('refuses impossible inputs instead of returning a number', () => {
    expect(() => passAtK(3, 2, 5)).toThrow();
    expect(() => passHatK(5, 6, 1)).toThrow();
    expect(() => passAtK(5, 2, 0)).toThrow();
  });

  test('the bootstrap is reproducible, brackets the mean, and collapses when every case agrees', () => {
    const a = bootstrapMean([1, 0, 1, 1, 0, 1, 1, 0, 1]);
    expect(a).toEqual(bootstrapMean([1, 0, 1, 1, 0, 1, 1, 0, 1]));
    expect(a.mean).toBeCloseTo(6 / 9, 12);
    expect(a.low).toBeLessThan(a.mean);
    expect(a.high).toBeGreaterThan(a.mean);
    expect(bootstrapMean([1, 1, 1])).toEqual({ mean: 1, low: 1, high: 1 });
  });
});
