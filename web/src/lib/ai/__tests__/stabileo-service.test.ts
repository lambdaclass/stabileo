import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openaiParams, openrouterProvider, OPENAI_MODEL } from '../providers/openai';
import { AiServiceError, type LlmRequest } from '../providers/types';
import { SERVICE_BUSY_WAITS_MS, interpretResults } from '../browser-provider';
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

const MODEL = 'anthropic/claude-sonnet-5.5';

function serviceAnswer(text: string): Response {
  const chunk = (delta: Record<string, unknown>, finish: string | null, usage?: unknown) =>
    `data: ${JSON.stringify({ id: 'gen-svc', object: 'chat.completion.chunk', created: 1, model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`;
  return sse([
    ': OPENROUTER PROCESSING\n\n',
    chunk({ role: 'assistant', content: '', reasoning: 'Thinking about the beam.' }, null),
    chunk({ content: text }, null),
    chunk({}, 'stop'),
    chunk({ content: '' }, 'stop', { prompt_tokens: 7, completion_tokens: 9, total_tokens: 16, cost: 0.0003 }),
    'data: [DONE]\n\n',
  ]);
}

const error = (status: number, code: string) =>
  new Response(JSON.stringify({ error: code, message: code }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });

const req: LlmRequest = { system: 'You are a test.', messages: [{ role: 'user', content: 'Build a beam' }], maxTokens: 8000 };

const interpret = (token = TOKEN) =>
  interpretResults({ provider: 'openrouter', apiKey: token, service: true, model: MODEL }, { maxMoment: 12 }, 'Is it reasonable?', 'en');

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://stabileo.test' });
});

afterEach(() => {
  setAuthHooks(null);
  vi.unstubAllGlobals();
});

describe('where a Stabileo AI request goes', () => {
  it('builds one address on this site\'s backend', () => {
    expect(new URL(serviceBaseUrl()).pathname).toBe('/api/v1/ai');
  });

  it('to the backend, streamed, with the access token as the bearer and the service\'s model, never to openrouter.ai', async () => {
    const calls = stubFetch(() => serviceAnswer('hello'));
    const tools = [{ name: 'create_beam', description: 'Beam', input_schema: { type: 'object' } }];
    const resp = await openrouterProvider(MODEL).complete(TOKEN, { ...req, tools }, serviceBaseUrl());

    expect(calls).toHaveLength(1);
    expect(new URL(calls[0].url).pathname).toBe('/api/v1/ai/chat/completions');
    expect(new URL(calls[0].url).host).not.toBe('openrouter.ai');
    expect(calls[0].headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].body.model).toBe(MODEL);
    expect(calls[0].body.stream).toBe(true);
    expect(calls[0].body.tool_choice).toBe('auto');
    expect(Object.keys(calls[0].body).sort()).toEqual(['max_completion_tokens', 'messages', 'model', 'reasoning_effort', 'stream', 'tool_choice', 'tools']);
    expect(resp).toMatchObject({ text: 'hello', toolCalls: [], model: MODEL, inputTokens: 7, outputTokens: 9, requestId: 'gen-svc' });
  });

  it('a whole request through the app goes to that one address with the model the account was given', async () => {
    const calls = stubFetch(() => serviceAnswer(JSON.stringify({ answer: 'Yes', assessment: 'ok', codeReferences: [], warnings: [] })));

    const answer = await interpret();

    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(['/api/v1/ai/chat/completions']);
    expect(calls[0].body.model).toBe(MODEL);
    expect(answer.answer).toBe('Yes');
  });

  it('NEGATIVE: an error OpenRouter sends inside the stream fails the request', async () => {
    stubFetch(() => sse([`data: ${JSON.stringify({ id: 'gen-svc', error: { code: 502, message: 'Provider disconnected' }, choices: [{ index: 0, delta: { content: '' }, finish_reason: 'error' }] })}\n\n`]));
    await expect(openrouterProvider(MODEL).complete(TOKEN, req, serviceBaseUrl())).rejects.toBeInstanceOf(Error);
  });

  it('NEGATIVE: a failed request is not sent again, so it is never charged twice', async () => {
    const calls = stubFetch(() => new Response(JSON.stringify({ error: 'provider_error', message: 'x' }), { status: 502, headers: { 'content-type': 'application/json' } }));
    await openrouterProvider(MODEL).complete(TOKEN, req, serviceBaseUrl()).catch(() => undefined);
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
    [429, 'rate_limited', 'ai.service.err.rate'],
  ];

  it.each(cases)('a %i says what happened in the reader\'s words', async (status, code, key) => {
    stubFetch(() => error(status, code));
    const err = await interpret().catch((e) => e);
    expect(err).toBeInstanceOf(AiServiceError);
    expect(err.message).toBe(t(key));
    expect(err.message).not.toContain(TOKEN);
  });

  it('a 409 is asked again a few seconds later, while the service frees the request before it, and said only when it stays busy', async () => {
    vi.useFakeTimers();
    try {
      let busy = 2;
      const calls = stubFetch(() => (busy-- > 0 ? error(409, 'request_in_flight') : serviceAnswer(JSON.stringify({ answer: 'Yes', assessment: 'ok', codeReferences: [], warnings: [] }))));
      const done = interpret();
      await vi.runAllTimersAsync();
      expect((await done).answer).toBe('Yes');
      expect(calls).toHaveLength(3);

      const always = stubFetch(() => error(409, 'request_in_flight'));
      const refused = interpret().catch((e) => e);
      await vi.runAllTimersAsync();
      const err = await refused;
      expect(always).toHaveLength(SERVICE_BUSY_WAITS_MS.length + 1);
      expect(err).toBeInstanceOf(AiServiceError);
      expect(err.message).toBe(t('ai.service.err.busy'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('an expired token is renewed once and the request sent again with the new one', async () => {
    let current = TOKEN;
    const refresh = vi.fn(async () => { current = RENEWED; return 'ok' as const; });
    setAuthHooks({ accessToken: () => current, refresh });
    const calls = stubFetch((call) => (call.headers.get('authorization') === `Bearer ${RENEWED}`
      ? serviceAnswer(JSON.stringify({ answer: 'Yes', assessment: 'ok', codeReferences: [], warnings: [] }))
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
    expect(err).toBeInstanceOf(AiServiceError);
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
    expect(keys.length).toBe(29);
    for (const dict of [es, en, pt, de, fr, tr] as Array<Record<string, string>>) {
      for (const key of keys) expect(dict[key], key).toBeTruthy();
    }
  });
});

describe('the balance in tokens', () => {
  it('is a cent a token: a balance rounds down, a charge rounds up, a tenth below 10', async () => {
    const { formatTokens, tokenAmount } = await import('../balance-format');
    expect(tokenAmount(5_000_000)).toBe(500);
    expect(tokenAmount(4_986_000)).toBe(498);
    expect(tokenAmount(95_000)).toBe(9.5);
    expect(tokenAmount(4_840)).toBe(0.4);
    expect(tokenAmount(4_840, 'charge')).toBe(0.5);
    expect(tokenAmount(12, 'charge')).toBe(0.1);
    expect(tokenAmount(0, 'charge')).toBe(0);
    expect(tokenAmount(-15_400, 'charge')).toBe(-1.5);
    expect(formatTokens(10_000, 'en')).toBe('1 token');
    expect(formatTokens(110_000_00, 'en')).toBe('1,100 tokens');
    expect(formatTokens(0, 'en')).toBe('0 tokens');
  });
});
