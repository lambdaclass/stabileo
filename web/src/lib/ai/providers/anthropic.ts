import Anthropic from '@anthropic-ai/sdk';
import {
  AiProviderError,
  abortError,
  kindForStatus,
  shortDetail,
  untypedFailure,
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  wordsOf,
} from './types';

export const ANTHROPIC_MODEL = 'claude-opus-5-5';
/** Dev server only: a local stand-in for the Anthropic API (scripted demos, a bridge). */
const DEV_BASE_URL: string | undefined = import.meta.env.DEV ? import.meta.env.VITE_ANTHROPIC_BASE_URL || undefined : undefined;

const CACHE = { type: 'ephemeral' as const };

function anthropicMessage(m: LlmMessage, opts: { lead?: string; cache?: boolean } = {}): Anthropic.MessageParam {
  if (!m.images?.length && !opts.lead && !opts.cache) return { role: m.role, content: m.content };
  return {
    role: m.role,
    content: [
      ...(m.images ?? []).map((img): Anthropic.ImageBlockParam => ({ type: 'image', source: { type: 'base64', media_type: img.mediaType, data: img.data } })),
      ...(opts.lead ? [{ type: 'text' as const, text: opts.lead }] : []),
      { type: 'text', text: m.content, ...(opts.cache ? { cache_control: CACHE } : {}) },
    ],
  };
}

/**
 * The conversation with two cache breakpoints: the system prompt, and the last turn of the history,
 * so a correction reads both from the cache. The request's context leads its last message, after them.
 */
export function cachedMessages(req: LlmRequest): Anthropic.MessageParam[] {
  const last = req.messages.length - 1;
  return req.messages.map((m, i) => anthropicMessage(m, {
    ...(i === last && req.context ? { lead: req.context } : {}),
    ...(i === last - 1 ? { cache: true } : {}),
  }));
}

export function anthropicParams(req: LlmRequest): Anthropic.MessageStreamParams {
  const params: Anthropic.MessageStreamParams = {
    model: ANTHROPIC_MODEL,
    max_tokens: req.maxTokens,
    thinking: { type: 'adaptive' },
    system: [{ type: 'text', text: req.system, cache_control: CACHE }],
    messages: cachedMessages(req),
    output_config: {
      effort: req.effort ?? 'high',
      ...(req.json ? { format: { type: 'json_schema' as const, schema: req.json.schema } } : {}),
    },
  };
  if (req.tools && req.tools.length > 0) {
    params.tools = req.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.input_schema as Anthropic.Tool.InputSchema,
      ...(tool.strict ? { strict: true } : {}),
    }));
    params.tool_choice = { type: 'auto', disable_parallel_tool_use: true };
  }
  return params;
}

export function mapAnthropicError(err: unknown, apiKey = ''): unknown {
  if (err instanceof Anthropic.APIUserAbortError) return abortError();
  if (err instanceof DOMException && err.name === 'AbortError') return err;
  if (err instanceof Anthropic.APIConnectionError) return new AiProviderError('connection');
  if (err instanceof Anthropic.AuthenticationError) return new AiProviderError('invalidKey', 401);
  if (err instanceof Anthropic.RateLimitError) return new AiProviderError('rateLimited', 429);
  if (err instanceof Anthropic.InternalServerError) return new AiProviderError('unavailable', err.status);
  if (err instanceof Anthropic.APIError) {
    // An error event in the middle of a stream has no status: it is the service's, with its cause, and not the connection's.
    if (err.status === undefined) return new AiProviderError('unavailable', undefined, shortDetail(wordsOf(err.error) ?? err.message, apiKey));
    const kind = kindForStatus(err.status);
    return new AiProviderError(kind, err.status, kind === 'badRequest' || kind === 'unknown' ? shortDetail(err.message, apiKey) : undefined);
  }
  if (err instanceof Anthropic.AnthropicError && /stream ended without|stream has ended/.test(err.message)) return new AiProviderError('truncated');
  // The SDK wraps a stream the network cut as its own error: it is the connection's, not a malformed answer.
  if (err instanceof Anthropic.AnthropicError && /network error|terminated|fetch failed|socket hang up|ECONNRESET/i.test(err.message)) return new AiProviderError('connection', undefined, shortDetail(err.message, apiKey));
  if (err instanceof Anthropic.AnthropicError) return new AiProviderError('badResponse', undefined, shortDetail(err.message, apiKey));
  return untypedFailure(err, apiKey);
}

export function readAnthropicMessage(msg: Anthropic.Message, startedAt: number): LlmResponse {
  if (msg.stop_reason === 'refusal') {
    throw new AiProviderError('refusal', undefined, shortDetail(msg.stop_details?.explanation ?? undefined));
  }
  if (msg.stop_reason === 'max_tokens' || msg.stop_reason === 'model_context_window_exceeded') {
    throw new AiProviderError('truncated');
  }
  const text: string[] = [];
  const toolCalls: LlmResponse['toolCalls'] = [];
  for (const block of msg.content) {
    if (block.type === 'text') text.push(block.text);
    else if (block.type === 'tool_use') toolCalls.push({ name: block.name, input: block.input });
  }
  return {
    text: text.join(''),
    toolCalls,
    model: msg.model,
    inputTokens: msg.usage.input_tokens,
    outputTokens: msg.usage.output_tokens,
    latencyMs: Math.round(performance.now() - startedAt),
    requestId: msg.id,
  };
}

export const anthropicProvider: LlmProvider = {
  async complete(apiKey, req) {
    if (req.signal?.aborted) throw abortError();
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, ...(DEV_BASE_URL ? { baseURL: DEV_BASE_URL } : {}) });
    const startedAt = performance.now();
    let msg: Anthropic.Message;
    try {
      const stream = client.messages.stream(anthropicParams(req), { signal: req.signal });
      const report = req.onProgress;
      if (report) {
        let tool: string | undefined;
        stream.on('thinking', () => report({ phase: 'thinking', tool }));
        stream.on('text', () => report({ phase: 'writing', tool }));
        stream.on('streamEvent', (ev) => {
          if (ev.type === 'content_block_start' && ev.content_block.type === 'tool_use') { tool = ev.content_block.name; report({ phase: 'writing', tool }); }
        });
        stream.on('inputJson', (_delta, input) => report({ phase: 'writing', tool, input }));
      }
      msg = await stream.finalMessage();
    } catch (err) {
      throw mapAnthropicError(err, apiKey);
    }
    return readAnthropicMessage(msg, startedAt);
  },
};
