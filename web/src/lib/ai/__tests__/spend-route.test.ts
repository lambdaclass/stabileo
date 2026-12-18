import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildModel, interpretResults } from '../browser-provider';
import { buildModel as clientBuildModel } from '../client';
import { ReservationMismatch, SandboxRouteUnavailable, SpendStepRefused, spendRun } from '../reservation';
import { setAuthHooks } from '../../api/client';

const TOKEN = 'access-token-0123456789abcdef';
const RENEWED = 'access-token-renewed-fedcba9876';
const MODEL = 'anthropic/claude-sonnet-5.5';
const SERVICE = { provider: 'openrouter' as const, apiKey: TOKEN, service: true, model: 'anthropic/claude-opus-5.5' };

interface Captured { url: string; headers: Headers; body: Record<string, unknown> }

function answer(text: string): Response {
  const chunk = (delta: Record<string, unknown>, finish: string | null, usage?: unknown) =>
    `data: ${JSON.stringify({ id: 'sandbox-x', object: 'chat.completion.chunk', created: 1, model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`;
  return new Response([chunk({ role: 'assistant', content: text }, null), chunk({}, 'stop', { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 }), 'data: [DONE]\n\n'].join(''), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const refusal = (status: number, code: string) => new Response(JSON.stringify({ error: code, message: code }), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });

function stubFetch(respond: (call: Captured) => Response | Promise<Response>): Captured[] {
  const calls: Captured[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const call = { url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body ?? '{}')) };
    calls.push(call);
    return respond(call);
  }));
  return calls;
}

const held = (operation: string, covers: string[]) => spendRun({ id: `hold-${operation}`, model: MODEL, operation, covers }, `panel-${operation}`);

const ask = (spend?: ReturnType<typeof held>, creds = SERVICE) =>
  buildModel(creds, 'una viga de 6 m', 'es', '2d', undefined, undefined, undefined, undefined, undefined, { intent: 'ask', ...(spend ? { spend } : {}) });
const build = (spend?: ReturnType<typeof held>) =>
  buildModel(SERVICE, 'una viga de 6 m', 'es', '2d', undefined, undefined, undefined, undefined, undefined, spend ? { spend } : {});

beforeEach(() => {
  vi.stubGlobal('location', { origin: 'https://stabileo.test' });
});

afterEach(() => {
  setAuthHooks(null);
  vi.unstubAllGlobals();
});

describe('a held run goes to the sandbox route or nowhere', () => {
  it('every call of a held run carries its own hold and step, under its own operation, while an unheld call at the same time goes as it always did', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const calls = stubFetch(async (call) => {
      if (!call.url.includes('/billing/sandbox/ai')) return answer(JSON.stringify({ answer: 'Sí', assessment: 'ok', codeReferences: [], warnings: [] }));
      await gate;
      return answer('Respuesta simulada.');
    });
    const run = held('build_model', ['edit_model', 'build_shed', 'build_footbridge', 'build_building']);
    const building = build(run);
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    await interpretResults(SERVICE, { maxMoment: 12 }, '¿Es razonable?', 'es');
    release();
    await building;

    const sandbox = calls.filter((c) => new URL(c.url).pathname === '/api/v1/billing/sandbox/ai/chat/completions');
    const usual = calls.filter((c) => new URL(c.url).pathname === '/api/v1/ai/chat/completions');
    expect(sandbox.length).toBeGreaterThanOrEqual(1);
    sandbox.forEach((c, i) => {
      expect(c.headers.get('x-stabileo-ai-reservation')).toBe('hold-build_model');
      expect(c.headers.get('x-stabileo-ai-step')).toBe(`panel-build_model:${i + 1}`);
      expect(c.headers.get('x-stabileo-ai-operation')).toBe('edit_model');
      expect(c.body.model).toBe(MODEL);
    });
    expect(usual).toHaveLength(1);
    expect(usual[0].headers.get('x-stabileo-ai-reservation')).toBeNull();
    expect(usual[0].body.model).toBe(SERVICE.model);
  });

  it('NEGATIVE: a held run with a key of its own, or with no AI at all, never reaches a provider', async () => {
    const calls = stubFetch(() => answer('x'));
    await expect(ask(held('chat', ['chat']), { provider: 'openrouter', apiKey: 'sk-or-own-key-0123456789', service: false, model: MODEL } as never)).rejects.toBeInstanceOf(SandboxRouteUnavailable);
    await expect(clientBuildModel('una viga', 'es', '2d', undefined, undefined, undefined, undefined, undefined, { spend: held('chat', ['chat']) })).rejects.toBeInstanceOf(SandboxRouteUnavailable);
    expect(calls).toHaveLength(0);
  });

  it('NEGATIVE: a request the quote does not cover is refused before it is sent', async () => {
    const calls = stubFetch(() => answer('x'));
    await expect(build(held('chat', ['chat']))).rejects.toBeInstanceOf(ReservationMismatch);
    expect(calls).toHaveLength(0);
  });

  it('a refused step (409, 404) is said at once and never asked again as if the service were busy', async () => {
    for (const [status, code] of [[409, 'hold_closed'], [404, 'not_found']] as const) {
      const calls = stubFetch(() => refusal(status, code));
      await expect(ask(held('chat', ['chat']))).rejects.toBeInstanceOf(SpendStepRefused);
      expect(calls).toHaveLength(1);
    }
  });

  it('a session renewed mid-step sends the same step again, under the same key', async () => {
    setAuthHooks({ accessToken: () => RENEWED, refresh: async () => 'ok' as const });
    let first = true;
    const calls = stubFetch(() => {
      if (first) { first = false; return refusal(401, 'invalid_token'); }
      return answer('ok');
    });
    await ask(held('chat', ['chat']));
    expect(calls.map((c) => c.headers.get('x-stabileo-ai-step'))).toEqual(['panel-chat:1', 'panel-chat:1']);
  });
});
