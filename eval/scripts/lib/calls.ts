// Model calls for evaluation, one row per call (EVALUATION_PLAN §9.3, EV-01).
// replay: re-validates saved real output with the current validator; no model calls.
// live: calls through the product explainer, so the prompt, spend guard,
//       redaction and validation are exactly what the app uses.
//
// This module feeds the model. It must never read evaluator ground truth.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  estimateCostUsd, lintClaims, resolveAliases, validateAnalysis, type Explainer, type ModelCallRecord, type SaveModelCall,
} from '@releaselens/analysis';
import { AnalysisResponseSchema, type ProfileId } from '@releaselens/contracts';
import { bundleHash, buildIdOf, contextOf, type FrozenCase, loadFrozenSet, loadRun } from './cases';

export type CallStatus = 'valid' | 'invalid' | 'error';

export type CallRow = {
  mode: 'live' | 'replay';
  caseId: string;
  runId: string;
  findingId: string;
  buildId: string;
  profileId: ProfileId;
  stepId: string;
  repeat: number;
  model: string;
  promptVersion: string;
  /** valid = would be shown as a live AI explanation; invalid = rejected by the validator; error = no usable output. */
  status: CallStatus;
  errorKind: string | null;
  /** Replay only: the verdict recorded when the call was made. */
  savedStatus?: CallStatus;
  validationErrors: string[];
  /** Claim-linter flags on the raw output (M3), counted whether or not other rules also rejected it. */
  claimFlags: string[];
  proposedCategory: string | null;
  proposedImpact: string | null;
  impactEvidenceCount: number | null;
  usage: { inputTokens: number; outputTokens: number } | null;
  estUsd: number | null;
  elapsedMs: number;
  bundleSha256: string;
  bundleChanged: boolean;
  raw: unknown;
};

function outputFields(raw: unknown, bundle: FrozenCase['bundle']) {
  const parsed = AnalysisResponseSchema.safeParse(raw);
  const a = parsed.success ? parsed.data.findings[0] : undefined;
  return {
    claimFlags: parsed.success ? lintClaims(parsed.data, bundle) : [],
    proposedCategory: a?.proposedCategory ?? null,
    proposedImpact: a?.userImpact.proposedImpact ?? null,
    impactEvidenceCount: a ? a.userImpact.evidenceIds.length : null,
  };
}

const costOf = (model: string, usage: CallRow['usage']) => (usage ? estimateCostUsd(model, usage) : null);
/** v3+ records cite short labels; translate them exactly as the product does before scoring. */
const resolved = (record: ModelCallRecord) => (record.evidenceAliases ? resolveAliases(record.raw, record.evidenceAliases) : record.raw);

/** Re-scores every saved model call under `runsDir/<runId>/model-calls/`. Makes no model calls. */
export function replaySaved(runsDir: string): CallRow[] {
  const rows: CallRow[] = [];
  for (const runId of readdirSync(runsDir).sort()) {
    const callsDir = join(runsDir, runId, 'model-calls');
    if (!existsSync(callsDir)) continue;
    const run = loadRun(join(runsDir, runId));
    for (const file of readdirSync(callsDir).sort()) {
      const record = JSON.parse(readFileSync(join(callsDir, file), 'utf8')) as ModelCallRecord;
      const finding = run.findings.find((f) => f.id === file.replace(/\.json$/, ''));
      if (!finding) continue;
      const { pair, bundle } = contextOf(run, finding);
      const savedStatus: CallStatus = record.error !== null ? 'error' : record.validation.length > 0 ? 'invalid' : 'valid';
      const validation = record.error === null ? validateAnalysis(resolved(record), { bundle, stepId: finding.stepId, profileId: pair.profileId }) : null;
      rows.push({
        mode: 'replay', caseId: `${buildIdOf(run)}-${finding.profileId}-${finding.stepId}`, runId: run.id, findingId: finding.id,
        buildId: buildIdOf(run), profileId: finding.profileId, stepId: finding.stepId, repeat: 1,
        model: record.model, promptVersion: record.promptVersion,
        status: validation === null ? 'error' : validation.ok ? 'valid' : 'invalid',
        errorKind: record.error === null ? null : 'recorded_error',
        savedStatus,
        validationErrors: validation && !validation.ok ? validation.errors : [],
        ...outputFields(resolved(record), bundle),
        usage: record.usage, estUsd: costOf(record.model, record.usage), elapsedMs: record.elapsedMs,
        bundleSha256: bundleHash(bundle), bundleChanged: false, raw: record.raw,
      });
    }
  }
  return rows;
}

/**
 * Re-scores the saved records of an earlier live eval run (`<resultsDir>/records/<caseId>-r<n>.json`)
 * against its frozen case set, with the current validator. Makes no model calls.
 * The bundle is rebuilt by current code; `bundleChanged` marks cases where that differs from the frozen hash.
 */
export function replayResults(resultsDir: string, setDir: string): CallRow[] {
  const cases = new Map(loadFrozenSet(setDir).map((c) => [c.caseId, c]));
  const priorRows = readFileSync(join(resultsDir, 'calls.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CallRow);
  return priorRows.map((prior) => {
    const c = cases.get(prior.caseId);
    if (!c) throw new Error(`Case ${prior.caseId} is not in ${setDir}`);
    const record = JSON.parse(readFileSync(join(resultsDir, 'records', `${prior.caseId}-r${prior.repeat}.json`), 'utf8')) as ModelCallRecord;
    const validation = record.error === null
      ? validateAnalysis(resolved(record), { bundle: c.bundle, stepId: c.finding.stepId, profileId: c.pair.profileId })
      : null;
    return {
      ...prior,
      mode: 'replay' as const,
      status: validation === null ? 'error' as const : validation.ok ? 'valid' as const : 'invalid' as const,
      savedStatus: prior.status,
      validationErrors: validation && !validation.ok ? validation.errors : [],
      ...outputFields(resolved(record), c.bundle),
      bundleSha256: c.bundleSha256,
      bundleChanged: c.bundleChanged,
    };
  });
}

/** An authentication or permission refusal: every later call with the same key fails the same way. */
export const isAuthFailure = (record: Pick<ModelCallRecord, 'error'>) =>
  record.error !== null && /\b(?:401|403)\b|authentication_error|permission_error/.test(record.error);

/**
 * Calls the explainer once per case per repeat, one call at a time.
 * Stops the whole batch after the first call for which `shouldStop` is true.
 * `makeExplainer` receives the record sink; pass the product's
 * createExplainerFromEnv (live) or createLiveExplainer with a stand-in (tests).
 */
export async function runLive(
  cases: FrozenCase[],
  makeExplainer: (save: SaveModelCall) => Explainer,
  repeats: number,
  onRecord: (row: CallRow, record: ModelCallRecord) => void,
  shouldStop: (record: ModelCallRecord) => boolean = () => false,
): Promise<CallRow[]> {
  const rows: CallRow[] = [];
  for (const c of cases) {
    for (let repeat = 1; repeat <= repeats; repeat += 1) {
      let record: ModelCallRecord | null = null;
      const explain = makeExplainer(async (_runId, _findingId, r) => { record = r; });
      const explanation = await explain({
        run: c.run, pair: c.pair, finding: c.finding, bundle: c.bundle, readImage: c.readImage,
      });
      const saved = record as ModelCallRecord | null;
      if (!saved) throw new Error(`Case ${c.caseId}: the explainer made no model call (is a live model configured?)`);
      const status: CallStatus = explanation.provenance === 'live_ai' ? 'valid' : explanation.status === 'invalid' ? 'invalid' : 'error';
      const row: CallRow = {
        mode: 'live', caseId: c.caseId, runId: c.run.id, findingId: c.finding.id, buildId: buildIdOf(c.run),
        profileId: c.pair.profileId, stepId: c.finding.stepId, repeat,
        model: saved.model, promptVersion: saved.promptVersion, status,
        errorKind: status === 'error' ? explanation.unavailableReason : null,
        validationErrors: explanation.validationErrors,
        ...outputFields(resolved(saved), c.bundle),
        usage: saved.usage, estUsd: costOf(saved.model, saved.usage), elapsedMs: saved.elapsedMs,
        bundleSha256: c.bundleSha256, bundleChanged: c.bundleChanged, raw: saved.raw,
      };
      onRecord(row, saved);
      rows.push(row);
      if (shouldStop(saved)) return rows;
    }
  }
  return rows;
}
