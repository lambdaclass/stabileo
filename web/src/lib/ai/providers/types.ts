import { t } from '../../i18n';
import type { ToolDef } from '../capabilities';

export type ImageMediaType = 'image/png' | 'image/jpeg' | 'image/webp';

export interface LlmImage {
  mediaType: ImageMediaType;
  /** Base64, without the data-URL prefix. */
  data: string;
}

export interface LlmMessage {
  role: 'user' | 'assistant';
  content: string;
  images?: LlmImage[];
}

export interface LlmRequest {
  /** What stays the same from one request to the next; providers cache it, with the history. */
  system: string;
  /**
   * What changes with every request (the model on the canvas), sent at the head of the last message
   * so it does not break the cached system prompt and history in front of it.
   */
  context?: string;
  messages: LlmMessage[];
  maxTokens: number;
  tools?: ToolDef[];
  json?: { name: string; schema: Record<string, unknown> };
  signal?: AbortSignal;
  /** How hard the model thinks before answering; high when not given. */
  effort?: 'medium' | 'high';
  /** Called by the providers that stream: Anthropic, and the OpenAI-compatible ones through the Stabileo service. */
  onProgress?: (p: LlmProgress) => void;
}

export interface LlmProgress {
  /** `waiting`: the service is full for a moment and the request goes again by itself. */
  phase: 'thinking' | 'writing' | 'waiting';
  tool?: string;
  input?: unknown;
}

export interface LlmToolCall {
  name: string;
  input: unknown;
}

export interface LlmResponse {
  text: string;
  toolCalls: LlmToolCall[];
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  requestId: string;
}

export type AiErrorKind =
  | 'invalidKey'
  | 'permission'
  | 'billing'
  | 'rateLimited'
  | 'unavailable'
  | 'connection'
  | 'badRequest'
  | 'refusal'
  | 'truncated'
  | 'badResponse'
  | 'unknown';

export const RETRYABLE_KINDS: ReadonlySet<AiErrorKind> = new Set(['rateLimited', 'unavailable', 'connection']);

export class AiProviderError extends Error {
  readonly kind: AiErrorKind;
  readonly retryable: boolean;
  readonly status?: number;

  constructor(kind: AiErrorKind, status?: number, detail?: string) {
    const base = t(`ai.err.${kind}`);
    super(detail ? `${base} (${detail})` : base);
    this.name = 'AiProviderError';
    this.kind = kind;
    this.retryable = RETRYABLE_KINDS.has(kind);
    this.status = status;
  }
}

/** Stabileo's service could not get an answer for a reason of its own; `resendAfterMs` when it says nothing was generated and the request may go once more. */
export class AiInterruptedError extends AiProviderError {
  readonly resendAfterMs: number | null;
  constructor(resendAfterMs: number | null) {
    super('unavailable', 503);
    this.resendAfterMs = resendAfterMs;
  }
}

/** The Stabileo AI service turned the request away (session, balance, busy, rate): said as it is, not as a bad answer. */
export class AiServiceError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
  }
}

export function abortError(): DOMException {
  return new DOMException('The request was cancelled', 'AbortError');
}

export function kindForStatus(status: number | undefined): AiErrorKind {
  if (status === undefined) return 'connection';
  if (status === 401) return 'invalidKey';
  if (status === 402) return 'billing';
  if (status === 403) return 'permission';
  if (status === 429) return 'rateLimited';
  if (status >= 500) return 'unavailable';
  if (status === 400 || status === 404 || status === 413 || status === 422) return 'badRequest';
  return 'unknown';
}

const KEY_LIKE = /sk-[A-Za-z0-9_-]{6,}/g;

export function shortDetail(message: string | undefined, apiKey = ''): string | undefined {
  if (!message) return undefined;
  const oneLine = (apiKey ? message.split(apiKey).join('[redacted]') : message).replace(KEY_LIKE, '[redacted]').replace(/\s+/g, ' ').trim();
  return oneLine.length > 200 ? `${oneLine.slice(0, 200)}…` : oneLine;
}

export interface LlmProvider {
  complete(apiKey: string, req: LlmRequest, serviceUrl?: string, resend?: boolean): Promise<LlmResponse>;
}

const ERROR_CHAIN = 8;

/** The words of a failure that is not an Error: a provider's error event says them in `message` or in `error.message`. */
export function wordsOf(v: unknown, deep = 0): string | undefined {
  if (typeof v === 'string') return v;
  if (!v || typeof v !== 'object' || deep > ERROR_CHAIN) return undefined;
  const o = v as { message?: unknown; error?: unknown };
  return typeof o.message === 'string' ? o.message : wordsOf(o.error, deep + 1);
}

/** A failure the provider's SDK did not type: a fetch cut mid-stream is the connection's, anything else keeps its words. */
export function untypedFailure(err: unknown, apiKey = ''): AiProviderError {
  const message = err instanceof Error ? err.message : wordsOf(err);
  if (err instanceof TypeError && /fetch|network|load failed|terminated|aborted|reset/i.test(message ?? '')) return new AiProviderError('connection', undefined, shortDetail(message, apiKey));
  return new AiProviderError('unknown', undefined, shortDetail(message, apiKey));
}

export function withoutKey(err: unknown, apiKey: string): unknown {
  if (err instanceof DOMException && err.name === 'AbortError') return err;
  if (!(err instanceof AiProviderError)) return untypedFailure(err, apiKey);
  if (apiKey && err.message.includes(apiKey.slice(0, 12))) return new AiProviderError(err.kind, err.status);
  return err;
}
