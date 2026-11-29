import { createHash } from 'node:crypto';
import type { Explanation, Finding, ProfilePair, Run } from '@releaselens/contracts';
import { AnthropicProvider } from './anthropic-provider';
import { BudgetError, type SpendLedger, withBudget } from './budget';
import { deterministicSummary } from './deterministic';
import type { EvidenceBundle } from './evidence';
import { renderPrompt, resolveAliases } from './prompt';
import type { AnalysisProvider } from './provider';
import { validateAnalysis } from './validate';

export type ExplainInput = {
  run: Run;
  pair: ProfilePair;
  finding: Pick<Finding, 'id' | 'stepId' | 'evidenceIds'>;
  bundle: EvidenceBundle;
  readImage: (id: string) => Promise<Buffer>;
  /** The run's cancellation signal; a cancelled run stops waiting on the model. */
  signal?: AbortSignal;
};

export type Explainer = (input: ExplainInput) => Promise<Explanation>;

/** Everything needed to audit one model call later. Never contains credentials. */
export type ModelCallRecord = {
  model: string;
  promptVersion: string;
  system: string;
  user: string;
  imageIds: string[];
  imageSha256: string[];
  /** v3+: the short labels the model saw → real evidence IDs. `raw` cites labels; translate with resolveAliases. */
  evidenceAliases?: Record<string, string>;
  raw: unknown | null;
  error: string | null;
  validation: string[];
  usage: { inputTokens: number; outputTokens: number } | null;
  elapsedMs: number;
  createdAt: string;
};

export type SaveModelCall = (runId: string, findingId: string, record: ModelCallRecord) => Promise<void>;

const PROVIDER_TIMEOUT_MS = 60_000;

const blank = (): Omit<Explanation, 'provenance' | 'status'> => ({
  summary: null, analysis: null, model: null, promptVersion: null, unavailableReason: null, validationErrors: [],
  createdAt: new Date().toISOString(),
});

/** Used when no model is configured: a labelled, evidence-citing fact summary, never presented as AI. */
export const deterministicExplainer: Explainer = async ({ pair, bundle }) => ({
  ...blank(),
  provenance: 'deterministic',
  status: 'unavailable',
  unavailableReason: 'not_configured',
  summary: deterministicSummary(bundle, pair),
});

export const unavailableExplanation = (reason: string): Explanation => ({
  ...blank(),
  provenance: 'unavailable',
  status: 'unavailable',
  unavailableReason: reason,
});

/**
 * One grounded model call per finding. The original output is always saved;
 * only output that passes validation is shown as an AI explanation.
 */
export function createLiveExplainer(provider: AnalysisProvider, saveModelCall: SaveModelCall, timeoutMs = PROVIDER_TIMEOUT_MS): Explainer {
  return async ({ run, pair, finding, bundle, readImage, signal }) => {
    const { system, user, promptVersion, aliases } = renderPrompt(bundle, run.request.flowHash);
    const labelOf = new Map(Object.entries(aliases).map(([label, id]) => [id, label]));
    const images = await Promise.all(bundle.imageIds.map(async (id) => ({ id, label: labelOf.get(id) ?? id, png: await readImage(id) })));
    const started = Date.now();
    let raw: unknown = null;
    let usage: ModelCallRecord['usage'] = null;
    let error: string | null = null;
    let failureReason = 'provider_error';
    try {
      // Phase 0 supplies no code diff, so the model may not suggest a code cause.
      const timeout = AbortSignal.timeout(timeoutMs);
      ({ raw, usage } = await provider.analyze({
        system, user, images: images.map((i) => ({ id: i.label, png: i.png })), codeContext: false, signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      }));
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
      if (err instanceof BudgetError) failureReason = err.code;
    }
    const validation = error === null ? validateAnalysis(resolveAliases(raw, aliases), { bundle, stepId: finding.stepId, profileId: pair.profileId }) : null;

    await saveModelCall(run.id, finding.id, {
      model: provider.model,
      promptVersion,
      system,
      user,
      imageIds: images.map((i) => i.id),
      imageSha256: images.map((i) => createHash('sha256').update(i.png).digest('hex')),
      evidenceAliases: aliases,
      raw,
      error,
      validation: validation && !validation.ok ? validation.errors : [],
      usage,
      elapsedMs: Date.now() - started,
      createdAt: new Date().toISOString(),
    });

    const identity = { model: provider.model, promptVersion };
    if (!validation) return { ...unavailableExplanation(failureReason), ...identity };
    if (!validation.ok) {
      return {
        ...blank(), ...identity, provenance: 'unavailable', status: 'invalid',
        unavailableReason: 'invalid_model_output', validationErrors: validation.errors,
      };
    }
    return { ...blank(), ...identity, provenance: 'live_ai', status: 'complete', analysis: validation.analysis, summary: validation.analysis.summary };
  };
}

export type ExplainerEnvDeps = {
  saveModelCall: SaveModelCall;
  ledger: SpendLedger;
  makeProvider?: (apiKey: string, model: string) => AnalysisProvider;
};

/**
 * No key → deterministic summary (labelled). Key without AI_MODEL or
 * AI_BUDGET_USD → visibly unavailable. All three → live provider behind the
 * spend guard. The key never reaches a saved record.
 */
export function createExplainerFromEnv(env: Record<string, string | undefined>, deps: ExplainerEnvDeps): Explainer {
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return deterministicExplainer;
  const model = env.AI_MODEL?.trim();
  if (!model) return async () => unavailableExplanation('AI_MODEL not configured');
  const budget = Number(env.AI_BUDGET_USD);
  if (!env.AI_BUDGET_USD?.trim() || !Number.isFinite(budget) || budget <= 0) {
    return async () => unavailableExplanation('AI_BUDGET_USD not configured');
  }

  const makeProvider = deps.makeProvider ?? ((key: string, m: string) => new AnthropicProvider(key, m));
  const redactingSave: SaveModelCall = (runId, findingId, record) =>
    deps.saveModelCall(runId, findingId, JSON.parse(JSON.stringify(record).replaceAll(apiKey, '[redacted]')) as ModelCallRecord);
  return createLiveExplainer(withBudget(makeProvider(apiKey, model), deps.ledger, budget), redactingSave);
}
