// OpenAI behind the product's AnalysisProvider, for evals only (decision 0012 §7).
// Same prompt, images and schema as the Claude calls.
import { type AnalysisProvider, type AnalysisRequest, type AnalysisResult, ProviderResponseError } from '@releaselens/analysis';
import { AnalysisResponseNoCauseSchema, AnalysisResponseSchema } from '@releaselens/contracts';
import OpenAI from 'openai';
import { z } from 'zod';

type JsonSchema = Record<string, unknown>;

// Strict mode doesn't list string-length keywords as supported, so they are left out of the request;
// the product validator still enforces them on the answer.
const UNSUPPORTED = new Set(['$schema', 'minLength', 'maxLength', 'default']);
function strip(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strip);
  if (node === null || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([k]) => !UNSUPPORTED.has(k)).map(([k, v]) => [k, strip(v)]));
}
export const requestSchema = (codeContext: boolean): JsonSchema =>
  strip(z.toJSONSchema(codeContext ? AnalysisResponseSchema : AnalysisResponseNoCauseSchema)) as JsonSchema;

export class OpenAIProvider implements AnalysisProvider {
  private readonly client: OpenAI;

  constructor(apiKey: string, readonly model: string, private readonly opts: { baseURL?: string; timeoutMs: number; effort: 'low' | 'medium' | 'high' }) {
    this.client = new OpenAI({ apiKey, baseURL: opts.baseURL, timeout: opts.timeoutMs, maxRetries: 1 });
  }

  async analyze(req: AnalysisRequest): Promise<AnalysisResult> {
    const content: OpenAI.Responses.ResponseInputContent[] = [];
    for (const image of req.images) {
      content.push({ type: 'input_text', text: `Image evidence ID ${image.id}:` });
      content.push({ type: 'input_image', detail: 'auto', image_url: `data:image/png;base64,${image.png.toString('base64')}` });
    }
    content.push({ type: 'input_text', text: req.user });

    let response: OpenAI.Responses.Response;
    try {
      response = await this.client.responses.create({
        model: this.model,
        instructions: req.system,
        input: [{ role: 'user', content }],
        max_output_tokens: 16_000,
        reasoning: { effort: this.opts.effort },
        store: false,
        text: { format: { type: 'json_schema', name: 'finding_analysis', strict: true, schema: requestSchema(req.codeContext) } },
      }, { signal: req.signal });
    } catch (err) {
      if (err instanceof OpenAI.APIError && err.status !== undefined) {
        throw new ProviderResponseError(`OpenAI API error ${err.status}: ${err.message}`, null, false);
      }
      throw err;
    }

    const usage = response.usage ? { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens } : null;
    const refused = response.output.some((o) => o.type === 'message' && o.content.some((c) => c.type === 'refusal'));
    if (refused) throw new ProviderResponseError('The model declined the request (refusal).', usage);
    if (response.status !== 'completed') {
      throw new ProviderResponseError(
        response.incomplete_details?.reason === 'max_output_tokens' ? 'The model output was truncated at max_output_tokens.' : `The response was ${response.status}.`, usage,
      );
    }
    let raw: unknown = response.output_text;
    try {
      raw = JSON.parse(response.output_text);
    } catch {
      // Keep the unparseable text; the validator rejects it.
    }
    return { raw, usage, servedModel: response.model };
  }
}
