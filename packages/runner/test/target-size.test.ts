import { describe, expect, test } from 'vitest';
import { assessTargetSize } from '../src/target-size';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe('SC 2.5.8 target size measurement', () => {
  test('a 24×24 target meets the minimum and needs no spacing check', () => {
    expect(assessTargetSize(box(0, 0, 24, 24), [box(24, 0, 24, 24)])).toMatchObject({ belowMinimum: false, spacing: null });
  });

  test('an undersized target with nothing inside its 24 px circle passes the spacing exception', () => {
    const r = assessTargetSize(box(100, 100, 16, 16), [box(140, 100, 16, 16), box(100, 100, 16, 16)]);
    expect(r).toMatchObject({ width: 16, height: 16, belowMinimum: true, spacing: 'clear' });
    expect(r.exceptionsNotEvaluated).toEqual(['inline', 'user_agent_control', 'equivalent', 'essential']);
  });

  test('an undersized target whose circle reaches a neighbouring target overlaps', () => {
    // Centre at (108,108); a full-size button starting 2 px away is inside the 12 px radius.
    expect(assessTargetSize(box(100, 100, 16, 16), [box(118, 90, 60, 40)]).spacing).toBe('overlaps');
  });

  test('two undersized targets closer than 24 px centre to centre overlap', () => {
    expect(assessTargetSize(box(100, 100, 10, 10), [box(120, 100, 10, 10)]).spacing).toBe('overlaps');
    expect(assessTargetSize(box(100, 100, 10, 10), [box(125, 100, 10, 10)]).spacing).toBe('clear');
  });
});
