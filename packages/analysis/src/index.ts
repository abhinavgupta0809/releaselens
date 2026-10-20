export { classifyPair, type PairClassification } from './compare';
export { buildEvidenceBundle, observationId, type EvidenceBundle, type EvidenceItem } from './evidence';
export { deterministicSummary } from './deterministic';
export {
  createExplainerFromEnv, createLiveExplainer, deterministicExplainer, unavailableExplanation,
  type ExplainInput, type Explainer, type ModelCallRecord, type SaveModelCall,
} from './explain';
export { AnthropicProvider } from './anthropic-provider';
export { renderPrompt, PROMPT_VERSION } from './prompt';
export { validateAnalysis, type ValidationResult } from './validate';
export type { AnalysisProvider, AnalysisRequest, AnalysisResult } from './provider';
