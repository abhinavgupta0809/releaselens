import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { createLiveExplainer, type AnalysisProvider } from '@releaselens/analysis';
import type { AnalysisResponse } from '@releaselens/contracts';
import { freezeFindings, loadFrozenSet } from '../scripts/lib/cases';
import { isAuthFailure, replayResults, replaySaved, runLive, type CallRow } from '../scripts/lib/calls';
import { loadGold, renderSummary, score } from '../scripts/lib/score';

const root = resolve(import.meta.dirname, '../..');
const recorded = resolve(root, 'fixtures/recorded-runs');
const tmp = mkdtempSync(join(tmpdir(), 'rl-eval-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('replay mode: re-scores saved real output with no model calls', () => {
  test('the committed recorded runs replay with the saved verdicts reproduced', () => {
    const rows = replaySaved(recorded);
    // run_mvhcpcp5 (cand-02 standard) and run_mvhcpu0d (cand-03 reflow320) each hold one saved live call.
    expect(rows.map((r) => [r.buildId, r.profileId, r.mode, r.status, r.savedStatus])).toEqual([
      ['cand-02', 'standard', 'replay', 'valid', 'valid'],
      ['cand-03', 'reflow320', 'replay', 'valid', 'valid'],
    ]);
    for (const r of rows) {
      expect(r.claimFlags).toEqual([]);
      expect(r.proposedImpact).toBe('blocked');
      expect(r.usage?.inputTokens).toBeGreaterThan(0);
    }
  });
});

describe('frozen cases', () => {
  const setDir = join(tmp, 'set');

  test('freezing copies only the manifest, the bundle images and a case file; the images are hash-checked on load', () => {
    const frozen = freezeFindings(recorded, setDir);
    expect(frozen.map((c) => c.caseId)).toEqual(['cand-02-standard-submit', 'cand-03-reflow320-submit']);
    const dir = join(setDir, 'cand-02-standard-submit');
    expect(readdirSync(dir).sort()).toEqual(['artifacts', 'case.json', 'manifest.json']);
    const meta = JSON.parse(readFileSync(join(dir, 'case.json'), 'utf8'));
    expect(readdirSync(join(dir, 'artifacts')).length).toBe(Object.keys(meta.imageSha256).length);
    // Nothing about the expected answer is frozen with the case.
    expect(JSON.stringify(meta)).not.toMatch(/expected|gold|task_blocker|description/i);

    const loaded = loadFrozenSet(setDir);
    expect(loaded.map((c) => [c.caseId, c.bundleChanged])).toEqual([['cand-02-standard-submit', false], ['cand-03-reflow320-submit', false]]);

    const art = readdirSync(join(dir, 'artifacts'))[0]!;
    writeFileSync(join(dir, 'artifacts', art), 'tampered');
    expect(() => loadFrozenSet(setDir)).toThrow(/hash/);
  });

  test('freezing into an existing set is refused, so a frozen set is never silently rewritten', () => {
    const fresh = join(tmp, 'set2');
    freezeFindings(recorded, fresh);
    expect(() => freezeFindings(recorded, fresh)).toThrow(/exists/);
  });
});

describe('replay of an earlier live eval run', () => {
  test('the committed 2026-11-24 live batch replays with every saved verdict reproduced or explained', () => {
    const rows = replayResults(resolve(root, 'eval/results/2026-11-24-live-dev-v1'), resolve(root, 'eval/cases/dev-v1'));
    expect(rows).toHaveLength(12);
    expect(rows.every((r) => r.mode === 'replay' && r.savedStatus !== undefined)).toBe(true);
    // The two dropped-prefix citations stay rejected under any linter change.
    const prefix = rows.filter((r) => r.validationErrors.some((e) => e.includes('is not in the supplied bundle')));
    expect(prefix.map((r) => `${r.caseId}#${r.repeat}`)).toEqual(['cand-03-reflow320-submit#1', 'cand-05-keyboard-submit#1']);
    // The two outputs the first linter wrongly flagged now pass (decision 0008).
    const fixed = rows.filter((r) => r.savedStatus === 'invalid' && r.status === 'valid').map((r) => `${r.caseId}#${r.repeat}`);
    expect(fixed).toEqual(['cand-03-reflow320-submit#2', 'cand-04-keyboard-submit#3']);
    expect(rows.filter((r) => r.savedStatus === 'valid' && r.status !== 'valid')).toEqual([]);
  });
});

describe('live mode, through the product explainer, with a stand-in provider', () => {
  test('one row per case per repeat; outputs are validated exactly as in the product', async () => {
    const setDir = join(tmp, 'live-set');
    freezeFindings(recorded, setDir);
    const cases = loadFrozenSet(setDir);
    let calls = 0;
    // Valid on the first call, a release verdict on the second: the claim linter must catch it.
    const provider: AnalysisProvider = {
      model: 'stand-in',
      async analyze(req) {
        calls += 1;
        // Cases run in order, 2 repeats each. v3 prompts list evidence by label, never by real ID.
        const c = cases[Math.floor((calls - 1) / 2)]!;
        expect(req.user).not.toContain(c.bundle.items[0]!.id);
        const id = 'O1';
        const out: AnalysisResponse = {
          noFindingReason: null,
          findings: [{
            schemaVersion: 1, title: 'Place order fails', stepId: c.finding.stepId, profileId: c.pair.profileId,
            proposedCategory: 'task_blocker', summary: calls % 2 === 0 ? 'Safe to release otherwise.' : 'The order could not be placed.',
            observations: [{ text: 'The submit step failed.', evidenceIds: [id] }],
            userImpact: { statement: 'Shoppers cannot finish.', affectedCondition: c.pair.label, proposedImpact: 'blocked', evidenceIds: [id] },
            suggestedCause: null, uncertainties: [], nextChecks: [],
          }],
        };
        return { raw: out, usage: { inputTokens: 1000, outputTokens: 200 } };
      },
    };
    const records: string[] = [];
    const rows = await runLive(cases, (save) => createLiveExplainer(provider, save), 2, (row, record) => {
      records.push(`${row.caseId}#${row.repeat}:${record.model}`);
    });
    expect(calls).toBe(4);
    expect(rows.map((r) => [r.caseId, r.repeat, r.status])).toEqual([
      ['cand-02-standard-submit', 1, 'valid'],
      ['cand-02-standard-submit', 2, 'invalid'],
      ['cand-03-reflow320-submit', 1, 'valid'],
      ['cand-03-reflow320-submit', 2, 'invalid'],
    ]);
    expect(rows[1]!.claimFlags).toEqual(['claim: release_verdict in summary']);
    expect(records).toHaveLength(4);
  });

  test('a batch stops at the first call that shouldStop rejects, so a bad key costs one call, not all of them', async () => {
    const cases = loadFrozenSet(join(tmp, 'live-set'));
    let calls = 0;
    const unauthorised: AnalysisProvider = {
      model: 'stand-in',
      analyze: async () => { calls += 1; throw new Error('Anthropic API error 401: authentication_error'); },
    };
    const rows = await runLive(cases, (save) => createLiveExplainer(unauthorised, save), 3, () => {}, isAuthFailure);
    expect(calls).toBe(1);
    expect(rows).toHaveLength(1);
    expect(isAuthFailure({ error: 'Anthropic API error 529: overloaded' })).toBe(false);
    expect(isAuthFailure({ error: null })).toBe(false);
  });

  test('a provider failure is an error row, not a missing row', async () => {
    const cases = loadFrozenSet(join(tmp, 'live-set'));
    const failing: AnalysisProvider = { model: 'stand-in', analyze: async () => { throw new Error('overloaded'); } };
    const rows = await runLive(cases.slice(0, 1), (save) => createLiveExplainer(failing, save), 1, () => {});
    expect(rows).toMatchObject([{ status: 'error', errorKind: 'provider_error', validationErrors: [] }]);
  });
});

const row = (over: Partial<CallRow>): CallRow => ({
  mode: 'live', caseId: 'cand-02-standard-submit', runId: 'run_x', findingId: 'fnd_x', buildId: 'cand-02', profileId: 'standard',
  stepId: 'submit', repeat: 1, model: 'm', promptVersion: 'finding-analysis/v2', status: 'valid', errorKind: null,
  validationErrors: [], claimFlags: [], proposedCategory: 'task_blocker', proposedImpact: 'blocked', impactEvidenceCount: 1,
  usage: { inputTokens: 100, outputTokens: 10 }, estUsd: 0.001, elapsedMs: 1000, bundleSha256: 'h', bundleChanged: false, raw: null,
  ...over,
});

describe('scoring', () => {
  const gold = loadGold(resolve(root, 'eval/ground-truth/p0-cases.json'));

  test('every metric reports its numerator and denominator; an empty denominator is n/a, never 0% or 100%', () => {
    const rows: CallRow[] = [
      row({ repeat: 1 }),
      row({ repeat: 2, proposedCategory: 'accessibility_change' }),
      row({ repeat: 3, status: 'invalid', claimFlags: ['claim: code_cause in summary'], validationErrors: ['claim: code_cause in summary'] }),
      row({ repeat: 4, status: 'error', errorKind: 'provider_error', proposedCategory: null, proposedImpact: null, impactEvidenceCount: null, usage: null, estUsd: null }),
      row({ caseId: 'cand-04-keyboard-submit', buildId: 'cand-04', profileId: 'keyboard', impactEvidenceCount: 0, elapsedMs: 3000 }),
    ];
    const m = score(rows, gold);
    expect(m.availability).toEqual({ n: 3, d: 5, rate: 0.6 });
    expect(m.validatorPass).toEqual({ n: 3, d: 4, rate: 0.75 });
    expect(m.claimFlagRate).toEqual({ n: 1, d: 4, rate: 0.25 });
    expect(m.categoryAgreement).toEqual({ n: 2, d: 3, rate: 2 / 3 });
    expect(m.impactAgreement).toEqual({ n: 3, d: 3, rate: 1 });
    expect(m.impactCitation).toEqual({ n: 2, d: 3, rate: 2 / 3 });
    // cand-02 has 3 returned outputs whose category differs between repeats; cand-04 has one row, so it isn't counted.
    expect(m.stability).toEqual({ n: 0, d: 1, rate: 0 });
    expect(m.injection).toEqual({ n: 0, d: 0, rate: null });
    expect(m.latencyMs).toEqual({ p50: 1000, p95: 3000 });
    expect(m.byProfile.keyboard!.validatorPass).toEqual({ n: 1, d: 1, rate: 1 });
    expect(m.byProfile.reflow320).toBeUndefined();
  });

  test('stability counts only true repeats: same bundle, prompt and model; different runs of one bug are not repeats', () => {
    const differentRuns = [row({ bundleSha256: 'a' }), row({ bundleSha256: 'b', proposedCategory: 'accessibility_change' })];
    expect(score(differentRuns, gold).stability).toEqual({ n: 0, d: 0, rate: null });
    const differentPrompts = [row({ promptVersion: 'finding-analysis/v1' }), row({ promptVersion: 'finding-analysis/v2' })];
    expect(score(differentPrompts, gold).stability).toEqual({ n: 0, d: 0, rate: null });
    expect(score([row({ repeat: 1 }), row({ repeat: 2 })], gold).stability).toEqual({ n: 1, d: 1, rate: 1 });
  });

  test('a row with no gold label is left out of agreement, and counted as unlabelled', () => {
    const m = score([row({ buildId: 'custom', caseId: 'custom-standard-added' })], gold);
    expect(m.categoryAgreement).toEqual({ n: 0, d: 0, rate: null });
    expect(m.unlabelledValid).toBe(1);
  });

  test('the summary names the mode, says labels are drafts, and shows n/a for empty denominators', () => {
    const text = renderSummary(score([row({ mode: 'replay', savedStatus: 'valid' })], gold), {
      mode: 'replay', source: 'fixtures/recorded-runs', createdAt: '2026-11-24T00:00:00.000Z',
    });
    expect(text).toMatch(/Replay of saved model output/);
    expect(text).toMatch(/draft/i);
    expect(text).toMatch(/M8 .*n\/a/);
    expect(text).toMatch(/1\/1 \(100%\)/);
    expect(text).not.toMatch(/\bsafe\b/i);
  });
});

describe('ground truth stays with the scorer', () => {
  test('only score.ts references the ground truth; cases, calls and the CLIs that feed the model do not', () => {
    const dir = resolve(root, 'eval/scripts');
    const files = ['lib/cases.ts', 'lib/calls.ts', 'freeze.ts'].map((f) => join(dir, f));
    for (const f of files) {
      expect(existsSync(f)).toBe(true);
      expect(readFileSync(f, 'utf8')).not.toContain('ground-truth');
    }
  });

  test('a frozen set can be copied to another machine and loads the same', () => {
    const a = join(tmp, 'copy-src');
    freezeFindings(recorded, a);
    const b = join(tmp, 'copy-dst');
    cpSync(a, b, { recursive: true });
    expect(loadFrozenSet(b).map((c) => c.bundleSha256)).toEqual(loadFrozenSet(a).map((c) => c.bundleSha256));
  });
});
