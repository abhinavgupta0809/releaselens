import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { AnalysisResponseNoCauseSchema, AnalysisResponseSchema } from '@releaselens/contracts';
import { type AnalysisProvider, type AnalysisRequest, type AnalysisResult, ProviderResponseError } from './provider';

const TIMEOUT_MS = 45_000;

export class AnthropicProvider implements AnalysisProvider {
  private readonly client: Anthropic;

  constructor(apiKey: string, readonly model: string, private readonly opts: { baseURL?: string; timeoutMs?: number; effort?: 'low' | 'medium' | 'high' } = {}) {
    // One retry: the SDK retries only transient failures (408/409/429/5xx, connection errors).
    this.client = new Anthropic({ apiKey, baseURL: opts.baseURL, timeout: opts.timeoutMs ?? TIMEOUT_MS, maxRetries: 1 });
  }

  async analyze(req: AnalysisRequest): Promise<AnalysisResult> {
    const content: Anthropic.ContentBlockParam[] = [];
    for (const image of req.images) {
      content.push({ type: 'text', text: `Image evidence ID ${image.id}:` });
      content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: image.png.toString('base64') } });
    }
    content.push({ type: 'text', text: req.user });

    let response: Anthropic.Message;
    try {
      response = await this.client.messages.create(
      {
        model: this.model,
        max_tokens: 16_000,
        system: req.system,
        messages: [{ role: 'user', content }],
        output_config: {
          ...(this.opts.effort ? { effort: this.opts.effort } : {}),
          format: zodOutputFormat(req.codeContext ? AnalysisResponseSchema : AnalysisResponseNoCauseSchema),
        },
      },
      { signal: req.signal },
      );
    } catch (err) {
      // An HTTP error response means the request was rejected and not billed.
      // Timeouts and dropped connections are rethrown as-is: billing unknown.
      if (err instanceof Anthropic.APIError && err.status !== undefined) {
        throw new ProviderResponseError(`Anthropic API error ${err.status}: ${err.message}`, null, false);
      }
      throw err;
    }

    const usage = { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens };
    if (response.stop_reason === 'refusal') throw new ProviderResponseError('The model declined the request (refusal).', usage);
    if (response.stop_reason === 'max_tokens') throw new ProviderResponseError('The model output was truncated at max_tokens.', usage);

    const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    let raw: unknown = text;
    try {
      raw = JSON.parse(text);
    } catch {
      // Keep the unparseable text as raw output; the validator rejects it.
    }
    return { raw, usage, servedModel: response.model };
  }
}
