// Models compared in decision 0012 §6–7. Evals only: the app itself stays on
// Haiku with its own price table and budget (decision 0003).
import { AnthropicProvider, type AnalysisProvider, type PriceTable, ProviderResponseError, withBudget } from '@releaselens/analysis';
import { FileSpendLedger } from '../../../apps/api/src/adapters/file-spend-ledger';
import { OpenAIProvider } from './openai-provider';

export type Vendor = 'anthropic' | 'openai';
export const EVAL_TIMEOUT_MS = 180_000;
export const EFFORT = 'medium';
/** Owner-approved caps, 2026-11-29 (decision 0012 §7). */
export const CAPS_USD: Record<Vendor, number> = { anthropic: 15, openai: 5 };

export const CONTESTANTS: { model: string; vendor: Vendor; label: string }[] = [
  { model: 'claude-haiku-5-5', vendor: 'anthropic', label: 'Claude Haiku 5.5' },
  { model: 'claude-opus-5-5', vendor: 'anthropic', label: 'Claude Opus 5.5' },
  { model: 'gpt-6-luna', vendor: 'openai', label: 'GPT-6 Luna' },
  { model: 'gpt-6.1-terra', vendor: 'openai', label: 'GPT-6.1 Terra' },
];
export const JUDGE_MODEL = 'claude-sonnet-5-5';

const flat = (inputPerMTok: number, outputPerMTok: number) => [{ maxPromptTokens: Number.POSITIVE_INFINITY, inputPerMTok, outputPerMTok }];
// Claude: claude-api skill model guide, cached 2026-11-03. OpenAI: developers.openai.com/api/docs/pricing.md, read 2026-11-29 (short context).
export const EVAL_PRICES: PriceTable = {
  asOf: '2026-11-29',
  models: {
    'claude-haiku-5-5': [{ maxPromptTokens: 100_000, inputPerMTok: 0.1, outputPerMTok: 0.5 }, ...flat(0.5, 2.5)],
    'claude-opus-5-5': flat(4, 20),
    'claude-sonnet-5-5': flat(2, 10),
    'gpt-6-luna': flat(0.1, 0.5),
    'gpt-6.1-terra': flat(1, 5),
  },
};

export const vendorKey = (vendor: Vendor, env: NodeJS.ProcessEnv) =>
  (vendor === 'anthropic' ? env.ANTHROPIC_API_KEY : env.OPENAI_API_KEY)?.trim() || null;

/** Fails a call answered by any other model than the one asked for (a dated snapshot of it is fine). */
export function assertServed(provider: AnalysisProvider): AnalysisProvider {
  return {
    model: provider.model,
    async analyze(req) {
      const result = await provider.analyze(req);
      if (result.servedModel === undefined || !(result.servedModel === provider.model || result.servedModel.startsWith(`${provider.model}-`))) {
        throw new ProviderResponseError(`Served by ${result.servedModel ?? 'an unnamed model'}, not ${provider.model}.`, result.usage);
      }
      return result;
    },
  };
}

export function ledgerFor(vendor: Vendor, spendDir: string) {
  return new FileSpendLedger(`${spendDir}/${vendor}`);
}

export function makeProvider(contestant: { model: string; vendor: Vendor }, key: string, spendDir: string): AnalysisProvider {
  const raw = contestant.vendor === 'anthropic'
    ? new AnthropicProvider(key, contestant.model, { timeoutMs: EVAL_TIMEOUT_MS, effort: EFFORT })
    : new OpenAIProvider(key, contestant.model, { timeoutMs: EVAL_TIMEOUT_MS, effort: EFFORT });
  return withBudget(assertServed(raw), ledgerFor(contestant.vendor, spendDir), CAPS_USD[contestant.vendor], EVAL_PRICES);
}
