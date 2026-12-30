import OpenAI from 'openai';
import type {
  ChatCompletion,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
} from 'openai/resources/chat/completions';
import { partialParse } from 'openai/_vendor/partial-json-parser/parser.mjs';
import {
  AiInterruptedError,
  AiProviderError,
  abortError,
  kindForStatus,
  shortDetail,
  untypedFailure,
  type LlmMessage,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from './types';

export const OPENAI_MODEL = 'gpt-6-astra';
export const GEMINI_MODEL = 'gemini-4-neon';
export const OPENROUTER_URL = 'https://openrouter.ai/api/v1';

export interface OpenAiCompatible {
  model: string;
  baseURL?: string;
  parallelToolCalls: boolean;
  /** OpenRouter: mark the system prompt and the history for the provider's prompt cache (`cache_control`). */
  cacheControl?: boolean;
}

const OPENAI: OpenAiCompatible = { model: OPENAI_MODEL, parallelToolCalls: true };
const CACHE = { type: 'ephemeral' as const };

type Part = { type: 'text'; text: string; cache_control?: typeof CACHE } | { type: 'image_url'; image_url: { url: string } };

function openaiMessage(m: LlmMessage, opts: { lead?: string; cache?: boolean } = {}): ChatCompletionMessageParam {
  if (!m.images?.length && !opts.lead && !opts.cache) return { role: m.role, content: m.content } as ChatCompletionMessageParam;
  const parts: Part[] = [
    ...(opts.lead ? [{ type: 'text' as const, text: opts.lead }] : []),
    { type: 'text', text: m.content, ...(opts.cache ? { cache_control: CACHE } : {}) },
    ...(m.role === 'user' ? (m.images ?? []).map((img) => ({ type: 'image_url' as const, image_url: { url: `data:${img.mediaType};base64,${img.data}` } })) : []),
  ];
  return { role: m.role, content: parts } as ChatCompletionMessageParam;
}

export function openaiParams(req: LlmRequest, target: OpenAiCompatible = OPENAI): ChatCompletionCreateParamsNonStreaming {
  const cache = !!target.cacheControl;
  const last = req.messages.length - 1;
  const messages: ChatCompletionMessageParam[] = [
    (cache ? { role: 'system', content: [{ type: 'text', text: req.system, cache_control: CACHE }] } : { role: 'system', content: req.system }) as ChatCompletionMessageParam,
    ...req.messages.map((m, i) => openaiMessage(m, {
      ...(i === last && req.context ? { lead: req.context } : {}),
      ...(cache && i === last - 1 ? { cache: true } : {}),
    })),
  ];
  const params: ChatCompletionCreateParamsNonStreaming = {
    model: target.model,
    messages,
    max_completion_tokens: req.maxTokens,
    reasoning_effort: req.effort ?? 'high',
  };
  if (req.tools && req.tools.length > 0) {
    params.tools = req.tools.map((tool) => ({
      type: 'function' as const,
      function: { name: tool.name, description: tool.description, parameters: tool.input_schema },
    }));
    params.tool_choice = 'auto';
    if (target.parallelToolCalls) params.parallel_tool_calls = false;
  }
  if (req.json) {
    params.response_format = {
      type: 'json_schema',
      json_schema: { name: req.json.name, schema: req.json.schema, strict: true },
    };
  }
  return params;
}

/** The longest the service may ask for before the one resend. */
const LONGEST_RESEND_WAIT_S = 30;

/** What Stabileo's own service answers that a provider would not. */
function mapServiceError(err: unknown): AiProviderError | null {
  if (!(err instanceof OpenAI.APIError)) return null;
  // Inside an answer that had started, these are about Stabileo's account with the provider, not the person's.
  if (err.status === undefined && [401, 402, 403].includes(Number(err.code))) return new AiProviderError('unavailable');
  const code: unknown = err.error;
  if (code === 'ai_interrupted') {
    const s = Number(err.headers?.get('retry-after') ?? NaN);
    return new AiInterruptedError(s > 0 && s <= LONGEST_RESEND_WAIT_S ? s * 1000 : null);
  }
  if (code === 'content_refused') return new AiProviderError('refusal', err.status);
  if (code === 'request_refused') return new AiProviderError('badRequest', err.status);
  return null;
}

export function mapOpenAiError(err: unknown, apiKey = ''): unknown {
  if (err instanceof OpenAI.APIUserAbortError) return abortError();
  if (err instanceof DOMException && err.name === 'AbortError') return err;
  if (err instanceof OpenAI.APIConnectionError) return new AiProviderError('connection');
  if (err instanceof OpenAI.AuthenticationError) return new AiProviderError('invalidKey', 401);
  if (err instanceof OpenAI.RateLimitError) {
    return new AiProviderError(err.code === 'insufficient_quota' ? 'billing' : 'rateLimited', 429);
  }
  if (err instanceof OpenAI.InternalServerError) return new AiProviderError('unavailable', err.status);
  // An error the provider sends inside a stream that had started: no status, and its words are the only cause there is.
  if (err instanceof OpenAI.APIError && err.status === undefined) return new AiProviderError('unavailable', undefined, shortDetail(err.message, apiKey));
  if (err instanceof OpenAI.APIError) {
    const kind = kindForStatus(err.status);
    return new AiProviderError(kind, err.status, kind === 'badRequest' || kind === 'unknown' ? shortDetail(err.message, apiKey) : undefined);
  }
  if (err instanceof OpenAI.OpenAIError && STREAM_CUT.test(err.message)) return new AiProviderError('truncated');
  if (err instanceof OpenAI.OpenAIError) return new AiProviderError('badResponse', undefined, shortDetail(err.message, apiKey));
  return untypedFailure(err, apiKey);
}

const STREAM_CUT = /missing finish_reason|request ended without sending any chunks|stream ended without/;

function parseArguments(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    throw new AiProviderError('badResponse');
  }
}

export function readOpenAiCompletion(completion: ChatCompletion, startedAt: number): LlmResponse {
  const choice = completion.choices[0];
  if (!choice) throw new AiProviderError('badResponse');
  if (choice.message.refusal) throw new AiProviderError('refusal', undefined, shortDetail(choice.message.refusal));
  if (choice.finish_reason === 'content_filter') throw new AiProviderError('refusal');
  if (choice.finish_reason === 'length') throw new AiProviderError('truncated');
  const toolCalls: LlmResponse['toolCalls'] = [];
  for (const call of choice.message.tool_calls ?? []) {
    if (call.type === 'function') toolCalls.push({ name: call.function.name, input: parseArguments(call.function.arguments) });
  }
  return {
    text: choice.message.content ?? '',
    toolCalls,
    model: completion.model,
    inputTokens: completion.usage?.prompt_tokens ?? 0,
    outputTokens: completion.usage?.completion_tokens ?? 0,
    latencyMs: Math.round(performance.now() - startedAt),
    requestId: completion.id,
  };
}

/** The arguments so far are parsed whole on each delta, so a long answer is parsed at most this often. */
const PROGRESS_PARSE_MS = 100;

function partialInput(raw: string): unknown {
  try {
    return partialParse(raw);
  } catch {
    return undefined;
  }
}

export function streamed(client: OpenAI, req: LlmRequest, target: OpenAiCompatible): Promise<ChatCompletion> {
  const stream = client.chat.completions.stream({ ...openaiParams(req, target), stream: true }, { signal: req.signal });
  const report = req.onProgress;
  if (report) {
    stream.on('content.delta', () => report({ phase: 'writing' }));
    let parsedAt = -Infinity;
    stream.on('tool_calls.function.arguments.delta', (e) => {
      const now = performance.now();
      if (now - parsedAt < PROGRESS_PARSE_MS) { report({ phase: 'writing', tool: e.name }); return; }
      parsedAt = now;
      report({ phase: 'writing', tool: e.name, input: partialInput(e.arguments) });
    });
  }
  return stream.finalChatCompletion();
}

export function openAiCompatibleProvider(target: OpenAiCompatible): LlmProvider {
  return {
  async complete(apiKey, req, serviceUrl, resend) {
    if (req.signal?.aborted) throw abortError();
    const client = serviceUrl
      ? new OpenAI({ apiKey, baseURL: serviceUrl, dangerouslyAllowBrowser: true, maxRetries: 0, ...(resend ? { defaultHeaders: { 'X-Stabileo-AI-Resend': '1' } } : {}) })
      : new OpenAI({ apiKey, baseURL: target.baseURL, dangerouslyAllowBrowser: true, maxRetries: 2 });
    const startedAt = performance.now();
    let completion: ChatCompletion;
    try {
      completion = serviceUrl
        ? await streamed(client, req, target)
        : await client.chat.completions.create(openaiParams(req, target), { signal: req.signal });
    } catch (err) {
      throw (serviceUrl && mapServiceError(err)) || mapOpenAiError(err, apiKey);
    }
    return readOpenAiCompletion(completion, startedAt);
  },
  };
}

export const openaiProvider: LlmProvider = openAiCompatibleProvider(OPENAI);
export const geminiProvider: LlmProvider = openAiCompatibleProvider({ model: GEMINI_MODEL, parallelToolCalls: false });

export function openrouterProvider(model: string): LlmProvider {
  return openAiCompatibleProvider({ model, baseURL: OPENROUTER_URL, parallelToolCalls: false, cacheControl: true });
}
