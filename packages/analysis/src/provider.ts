// Provider boundary: the model sees a bounded evidence bundle and returns raw
// output. Validation happens outside the provider, so any provider can be
// swapped in without changing the contracts.
export type AnalysisRequest = {
  system: string;
  user: string;
  images: { id: string; png: Buffer }[];
  /** Whether code evidence (a diff) was supplied; without it no cause may be suggested. */
  codeContext: boolean;
  signal: AbortSignal;
};

export type AnalysisResult = {
  raw: unknown;
  usage: { inputTokens: number; outputTokens: number } | null;
  /** The model the provider says answered; evals check it is the one they asked for. */
  servedModel?: string;
};

export interface AnalysisProvider {
  readonly model: string;
  analyze(req: AnalysisRequest): Promise<AnalysisResult>;
}

/**
 * A provider failure with what is known about billing: `usage` when the API
 * returned a (billed) response that could not be used, `billable: false` when
 * the request was rejected outright and not charged.
 */
export class ProviderResponseError extends Error {
  constructor(message: string, readonly usage: AnalysisResult['usage'], readonly billable = true) {
    super(message);
  }
}
