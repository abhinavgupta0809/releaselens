import { describe, expect, test } from 'vitest';
import { validateAnalysis } from '../src/index';
import { analysis, bundle, IDS, response } from './fixtures';

const ctx = { bundle, stepId: 'submit', profileId: 'standard' as const };
const errorsFor = (raw: unknown) => {
  const result = validateAnalysis(raw, ctx);
  return result.ok ? [] : result.errors;
};

describe('validateAnalysis', () => {
  test('accepts a grounded analysis', () => {
    const result = validateAnalysis(response([analysis()]), ctx);
    expect(result).toEqual({ ok: true, analysis: analysis() });
  });

  test('rejects evidence IDs that are not in the bundle', () => {
    const raw = response([analysis({ observations: [{ text: 'x', evidenceIds: ['obs:fake:123'] }] })]);
    expect(errorsFor(raw).join(' ')).toContain('obs:fake:123');
  });

  test('rejects unknown IDs in userImpact too', () => {
    const raw = response([analysis({ userImpact: { ...analysis().userImpact, evidenceIds: ['art_made_up'] } })]);
    expect(errorsFor(raw).join(' ')).toContain('art_made_up');
  });

  test('rejects a suggested cause when no code evidence was supplied', () => {
    const raw = response([analysis({ suggestedCause: { statement: 'A CSS change', codeEvidenceIds: [IDS.candSubmit], status: 'hypothesis' } })]);
    expect(errorsFor(raw).join(' ')).toMatch(/suggestedCause/);
  });

  test('rejects a step or profile mismatch', () => {
    expect(errorsFor(response([analysis({ stepId: 'review' })])).join(' ')).toMatch(/stepId/);
    expect(errorsFor(response([analysis({ profileId: 'reflow320' })])).join(' ')).toMatch(/profileId/);
  });

  test('rejects proposedImpact none for a blocked candidate', () => {
    const raw = response([analysis({ userImpact: { ...analysis().userImpact, proposedImpact: 'none' } })]);
    expect(errorsFor(raw).join(' ')).toMatch(/blocked/);
  });

  test('rejects an empty findings list when the candidate was blocked', () => {
    expect(errorsFor(response([], 'Looks fine')).join(' ')).toMatch(/blocked/);
  });

  test('rejects schema violations and non-objects', () => {
    expect(errorsFor({ findings: 'nope' }).length).toBeGreaterThan(0);
    expect(errorsFor('not json').length).toBeGreaterThan(0);
    expect(errorsFor(response([analysis({ summary: '<script>x</script>' })])).length).toBeGreaterThan(0);
  });
});
