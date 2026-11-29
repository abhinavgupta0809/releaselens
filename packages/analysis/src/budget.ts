import { type AnalysisProvider, type AnalysisRequest, type AnalysisResult, ProviderResponseError } from './provider';

// Dated price table used only for the local spend guard. Source: the
// claude-api skill's model guide (cached 2026-10-06). It is an estimate; the
// Anthropic Console spend limit is the authoritative cap.
export const PRICE_TABLE = {
  asOf: '2026-10-06',
  models: {
    'claude-haiku-5-5': [
      { maxPromptTokens: 100_000, inputPerMTok: 0.1, outputPerMTok: 0.5 },
      { maxPromptTokens: Number.POSITIVE_INFINITY, inputPerMTok: 0.5, outputPerMTok: 2.5 },
    ],
  } as Record<string, { maxPromptTokens: number; inputPerMTok: number; outputPerMTok: number }[]>,
};

/** Worst case reserved before a call: a 100K-token prompt plus max_tokens of output. Also charged for failures of unknown billing. */
const WORST_CASE = { inputTokens: 100_000, outputTokens: 16_000 };

export type Usage = { inputTokens: number; outputTokens: number };

export type PriceTable = { asOf: string; models: Record<string, { maxPromptTokens: number; inputPerMTok: number; outputPerMTok: number }[]> };

export function estimateCostUsd(model: string, usage: Usage, prices: PriceTable = PRICE_TABLE): number | null {
  const card = prices.models[model]?.find((tier) => usage.inputTokens <= tier.maxPromptTokens);
  if (!card) return null;
  return (usage.inputTokens * card.inputPerMTok + usage.outputTokens * card.outputPerMTok) / 1_000_000;
}

export type SpendEntry = { model: string; inputTokens: number; outputTokens: number; costUsd: number; at: string };

export interface SpendLedger {
  spentUsd(): Promise<number>;
  record(entry: SpendEntry): Promise<void>;
}

export class BudgetError extends Error {
  constructor(readonly code: 'budget_exhausted' | 'price_unknown', message: string) {
    super(message);
  }
}

/** Wraps a provider so no call starts unless its worst-case cost fits in the remaining budget. */
export function withBudget(provider: AnalysisProvider, ledger: SpendLedger, budgetUsd: number, prices: PriceTable = PRICE_TABLE): AnalysisProvider {
  return {
    model: provider.model,
    async analyze(req: AnalysisRequest): Promise<AnalysisResult> {
      const worstCase = estimateCostUsd(provider.model, WORST_CASE, prices);
      if (worstCase === null) {
        throw new BudgetError('price_unknown', `No dated price for ${provider.model}; the spend guard refuses to call it.`);
      }
      const spent = await ledger.spentUsd();
      if (spent + worstCase > budgetUsd) {
        throw new BudgetError('budget_exhausted', `Estimated spend $${spent.toFixed(4)} of $${budgetUsd} leaves too little for another call.`);
      }
      const charge = (usage: Usage) =>
        ledger.record({
          model: provider.model,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          costUsd: estimateCostUsd(provider.model, usage, prices) ?? worstCase,
          at: new Date().toISOString(),
        });
      let result: AnalysisResult;
      try {
        result = await provider.analyze(req);
      } catch (err) {
        // Count failures that may have been billed: actual usage when known,
        // nothing for a rejected request, the worst case when unknown.
        if (err instanceof ProviderResponseError) {
          if (err.usage) await charge(err.usage);
          else if (err.billable) await charge(WORST_CASE);
        } else {
          await charge(WORST_CASE);
        }
        throw err;
      }
      await charge(result.usage ?? WORST_CASE);
      return result;
    },
  };
}
