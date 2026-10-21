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
};

export interface AnalysisProvider {
  readonly model: string;
  analyze(req: AnalysisRequest): Promise<AnalysisResult>;
}
