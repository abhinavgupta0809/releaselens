export { classifyPair, type PairClassification } from './compare';
export { buildEvidenceBundle, observationId, type EvidenceBundle, type EvidenceItem } from './evidence';
export { deterministicSummary } from './deterministic';
export {
  createExplainerFromEnv, createLiveExplainer, deterministicExplainer, unavailableExplanation,
  type ExplainInput, type Explainer, type ExplainerEnvDeps, type ModelCallRecord, type SaveModelCall,
} from './explain';
export { AnthropicProvider } from './anthropic-provider';
export { evidenceAliases, renderPrompt, resolveAliases, PROMPT_VERSION, type RenderedPrompt } from './prompt';
export { validateAnalysis, type ValidationResult } from './validate';
export { lintClaims, type ClaimClass } from './claim-lint';
export { ProviderResponseError, type AnalysisProvider, type AnalysisRequest, type AnalysisResult } from './provider';
export { BudgetError, estimateCostUsd, PRICE_TABLE, withBudget, type PriceTable, type SpendEntry, type SpendLedger } from './budget';
export * from './plain-english';
