import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anthropicProvider, ANTHROPIC_MODEL } from '../providers/anthropic';
import { geminiProvider, openaiParams, openaiProvider, openrouterProvider, GEMINI_MODEL, OPENAI_MODEL } from '../providers/openai';
import type { LlmRequest } from '../providers/types';
import { interpretResults } from '../browser-provider';
import { AiActionError } from '../capabilities';
import { formatBalance, serviceBaseUrl } from '../service.svelte';
import { setAuthHooks } from '../../api/client';
import { t } from '../../i18n';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';

const TOKEN = 'access-token-0123456789abcdef';
const RENEWED = 'access-token-renewed-fedcba9876';

interface Captured {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}

function stubFetch(respond: (call: Captured) => Response): Captured[] {
  const calls: Captured[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const call = { url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? '{}')) };
    calls.push(call);
    return respond(call);
  }));
  return calls;
}

function sse(lines: string[]): Response {
  return new Response(lines.join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

function anthropicAnswer(text: string): Response {
  const events: Array<Record<string, unknown>> = [
    { type: 'message_start', message: { id: 'msg_svc', type: 'message', role: 'assistant', model: ANTHROPIC_MODEL, content: [], stop_reason: null, stop_sequence: null, stop_details: null, usage: { input_tokens: 11, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null, stop_details: null }, usage: { output_tokens: 42 } },
    { type: 'message_stop' },
  ];
  return sse(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`));
}

function openaiAnswer(text: string): Response {
  const chunk = (delta: Record<string, unknown>, finish: string | null, usage: unknown = null) =>
    `data: ${JSON.stringify({ id: 'chatcmpl_svc', object: 'chat.completion.chunk', created: 1, model: OPENAI_MODEL, choices: usage ? [] : [{ index: 0, delta, finish_reason: finish }], usage })}\n\n`;
  return sse([
    chunk({ role: 'assistant', content: text }, null),
    chunk({}, 'stop'),
    chunk({}, null, { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16 }),
    'data: [DONE]\n\n',
  ]);
}

const error = (status: number, code: string) =>
  new Response(JSON.stringify({ error: code, message: code }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });

const req: LlmRequest = { system: 'You are a test.', messages: [{ role: 'user', content: 'Build a beam' }], maxTokens: 8000 };

const interpret = (token = TOKEN) =>
  interpretResults({ provider: 'anthropic', apiKey: token, service: true }, { maxMoment: 12 }, 'Is it reasonable?', 'en');

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://stabileo.test' });
});

afterEach(() => {
  setAuthHooks(null);
  vi.unstubAllGlobals();
});

describe('where a Stabileo AI request goes', () => {
  it('builds each provider\'s address on this site\'s backend', () => {
    expect(new URL(serviceBaseUrl('anthropic')).pathname).toBe('/api/v1/ai/anthropic');
    expect(new URL(serviceBaseUrl('openai')).pathname).toBe('/api/v1/ai/openai/v1');
  });

  it('Anthropic: to the backend with the access token as a bearer, never to api.anthropic.com and never as x-api-key', async () => {
    const calls = stubFetch(() => anthropicAnswer('hi'));
    const resp = await anthropicProvider.complete(TOKEN, req, 'https://stabileo.test/api/v1/ai/anthropic');

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://stabileo.test/api/v1/ai/anthropic/v1/messages');
    expect(calls[0].headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].headers.get('x-api-key')).toBeNull();
    expect(calls[0].body.model).toBe(ANTHROPIC_MODEL);
    expect(calls[0].body.stream).toBe(true);
    expect(resp).toMatchObject({ text: 'hi', inputTokens: 11, outputTokens: 42, requestId: 'msg_svc' });
  });

  it('OpenAI: to the backend, streamed, with the access token as the bearer', async () => {
    const calls = stubFetch(() => openaiAnswer('hello'));
    const resp = await openaiProvider.complete(TOKEN, req, 'https://stabileo.test/api/v1/ai/openai/v1');

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://stabileo.test/api/v1/ai/openai/v1/chat/completions');
    expect(calls[0].headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].body.model).toBe(OPENAI_MODEL);
    expect(calls[0].body.stream).toBe(true);
    expect(resp).toMatchObject({ text: 'hello', requestId: 'chatcmpl_svc' });
  });

  it('Gemini: to the backend in OpenAI\'s shape, with its own model and without parallel_tool_calls', async () => {
    const calls = stubFetch(() => openaiAnswer('hallo'));
    const tools = [{ name: 'create_beam', description: 'Beam', input_schema: { type: 'object' } }];
    const resp = await geminiProvider.complete(TOKEN, { ...req, tools }, serviceBaseUrl('gemini'));

    expect(new URL(calls[0].url).pathname).toBe('/api/v1/ai/gemini/v1/chat/completions');
    expect(calls[0].headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].body.model).toBe(GEMINI_MODEL);
    expect(calls[0].body).not.toHaveProperty('parallel_tool_calls');
    expect(calls[0].body.tool_choice).toBe('auto');
    expect(resp.text).toBe('hallo');
  });

  it('NEGATIVE: a failed request is not sent again, so it is never charged twice', async () => {
    const calls = stubFetch(() => new Response(JSON.stringify({ error: 'provider_error', message: 'x' }), { status: 502, headers: { 'content-type': 'application/json' } }));
    await anthropicProvider.complete(TOKEN, req, 'https://stabileo.test/api/v1/ai/anthropic').catch(() => undefined);
    expect(calls).toHaveLength(1);
  });
});

describe('OpenRouter with a connected key', () => {
  const OR_KEY = 'sk-or-v1-test-0123456789abcdef';
  const completion = { id: 'gen-1', object: 'chat.completion', created: 0, model: 'anthropic/claude-opus-5.5', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'hi', refusal: null } }], usage: { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16 } };

  it('sends the key only to openrouter.ai, with the chosen model and no Stabileo endpoint', async () => {
    const calls = stubFetch(() => new Response(JSON.stringify(completion), { status: 200, headers: { 'content-type': 'application/json' } }));
    const resp = await openrouterProvider('anthropic/claude-opus-5.5').complete(OR_KEY, req);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(calls[0].headers.get('authorization')).toBe(`Bearer ${OR_KEY}`);
    expect(calls[0].body.model).toBe('anthropic/claude-opus-5.5');
    expect(calls[0].body).not.toHaveProperty('stream');
    expect(resp.text).toBe('hi');
  });

  it('leaves parallel_tool_calls out, which OpenRouter does not list for these models, and keeps it for OpenAI', () => {
    const tools = [{ name: 'create_beam', description: 'Beam', input_schema: { type: 'object' } }];
    expect(openaiParams({ ...req, tools }, { model: 'openai/gpt-6-astra', parallelToolCalls: false })).not.toHaveProperty('parallel_tool_calls');
    expect(openaiParams({ ...req, tools }).parallel_tool_calls).toBe(false);
    expect(openaiParams({ ...req, tools }).model).toBe(OPENAI_MODEL);
  });
});

describe('what the backend refuses', () => {
  const cases: Array<[number, string, string]> = [
    [402, 'insufficient_balance', 'ai.service.err.balance'],
    [403, 'ai_service_disabled', 'ai.service.err.off'],
    [409, 'request_in_flight', 'ai.service.err.busy'],
    [429, 'rate_limited', 'ai.service.err.rate'],
  ];

  it.each(cases)('a %i says what happened in the reader\'s words', async (status, code, key) => {
    stubFetch(() => error(status, code));
    const err = await interpret().catch((e) => e);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toBe(t(key));
    expect(err.message).not.toContain(TOKEN);
  });

  it('an expired token is renewed once and the request sent again with the new one', async () => {
    let current = TOKEN;
    const refresh = vi.fn(async () => { current = RENEWED; return 'ok' as const; });
    setAuthHooks({ accessToken: () => current, refresh });
    const calls = stubFetch((call) => (call.headers.get('authorization') === `Bearer ${RENEWED}`
      ? anthropicAnswer(JSON.stringify({ summary: 'ok', assessment: 'ok', items: [] }))
      : error(401, 'invalid_token')));

    await interpret().catch(() => undefined);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(calls.map((c) => c.headers.get('authorization'))).toEqual([`Bearer ${TOKEN}`, `Bearer ${RENEWED}`]);
  });

  it('NEGATIVE: a session that cannot be renewed asks to sign in again, without the token', async () => {
    setAuthHooks({ accessToken: () => TOKEN, refresh: async () => 'rejected' });
    const calls = stubFetch(() => error(401, 'invalid_token'));

    const err = await interpret().catch((e) => e);

    expect(calls).toHaveLength(1);
    expect(err).toBeInstanceOf(AiActionError);
    expect(err.message).toBe(t('ai.service.err.session'));
    expect(err.message).not.toContain(TOKEN);
  });
});

describe('the balance as the reader sees it', () => {
  it('is in dollars, with cents, and with more digits under a dollar', () => {
    expect(formatBalance(5_000_000, 'en')).toBe('$5.00');
    expect(formatBalance(986_000, 'en')).toBe('$0.986');
    expect(formatBalance(0, 'en')).toBe('$0.00');
    expect(formatBalance(-15_400, 'en')).toBe('-$0.0154');
  });
});

describe('every Stabileo AI text is in every full dictionary', () => {
  it('has a non-empty text in es, en, pt, de, fr and tr', () => {
    const keys = Object.keys(en).filter((k) => k.startsWith('ai.service.') || k.startsWith('ai.source.'));
    expect(keys.length).toBe(25);
    for (const dict of [es, en, pt, de, fr, tr] as Array<Record<string, string>>) {
      for (const key of keys) expect(dict[key], key).toBeTruthy();
    }
  });
});
