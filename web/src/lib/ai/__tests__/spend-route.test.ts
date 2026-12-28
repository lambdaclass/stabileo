import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const control = vi.hoisted(() => ({ state: 'off' as 'off' | 'on' | 'unknown', asked: 0 }));
vi.mock('../spend-control.svelte', () => ({ spendControlState: async () => { control.asked++; return control.state; } }));
import { buildModel, editPlanReading, explainDiagnostic, interpretResults, readPlan, reviewModel } from '../browser-provider';
import { buildModel as clientBuildModel } from '../client';
import { ReservationMismatch, SandboxRouteUnavailable, SpendNotCovered, SpendStepRefused, spendRun } from '../reservation';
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
  control.state = 'off';
  control.asked = 0;
});

afterEach(() => {
  setAuthHooks(null);
  vi.unstubAllGlobals();
});

describe('a held run goes to the sandbox route or nowhere', () => {
  it('every call of a held run carries its own hold and step, under its own operation, while an unheld managed call at the same time is stopped before it leaves', async () => {
    control.state = 'on';
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const calls = stubFetch(async (call) => {
      if (!call.url.includes('/billing/sandbox/ai')) return answer(JSON.stringify({ answer: 'Sí', assessment: 'ok', codeReferences: [], warnings: [] }));
      await gate;
      return answer('Respuesta simulada.');
    });
    const run = held('build_model', ['edit_model', 'build_shed', 'build_footbridge', 'build_building']);
    const building = build(run);
    await vi.waitFor(() => expect(calls).toHaveLength(1), { timeout: 4_000 });
    await expect(interpretResults(SERVICE, { maxMoment: 12 }, '¿Es razonable?', 'es')).rejects.toBeInstanceOf(SpendNotCovered);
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
    expect(usual).toHaveLength(0);
  });

  it('NEGATIVE: with the control on or unknown, no managed call without a hold leaves the browser; off, or with a key of the person\'s own, calls go as before', async () => {
    const calls = stubFetch((call) => (call.url.includes('/billing/sandbox/ai') ? answer('x') : answer(JSON.stringify({ answer: 'Sí', assessment: 'ok', codeReferences: [], warnings: [] }))));
    for (const state of ['on', 'unknown'] as const) {
      control.state = state;
      await expect(interpretResults(SERVICE, { maxMoment: 12 }, '¿Es razonable?', 'es')).rejects.toBeInstanceOf(SpendNotCovered);
      await expect(ask(undefined)).rejects.toBeInstanceOf(SpendNotCovered);
    }
    expect(calls).toHaveLength(0);

    control.state = 'on';
    await interpretResults({ provider: 'openrouter', apiKey: 'sk-or-own-key-0123456789', service: false, model: MODEL } as never, { maxMoment: 12 }, '¿Es razonable?', 'es').catch(() => undefined);
    expect(calls.map((c) => new URL(c.url).hostname)).toEqual(['openrouter.ai']);

    control.state = 'off';
    await interpretResults(SERVICE, { maxMoment: 12 }, '¿Es razonable?', 'es');
    expect(calls.filter((c) => new URL(c.url).pathname === '/api/v1/ai/chat/completions')).toHaveLength(1);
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

  it('every AI entry point, followed to the transport with the control on: the panel\'s quoted ones go to the sandbox under their own operation, every other managed one is stopped', async () => {
    control.state = 'on';
    const calls = stubFetch(() => answer('Respuesta simulada.'));
    const snapshot = { analysisMode: '2d', nodes: [], elements: [] };
    const diagnostics = [{ code: 'MECHANISM', severity: 'error' as const, message: 'mechanism' }];
    const image = { mediaType: 'image/png' as const, data: 'AAAA' };
    const cases: [string, ReturnType<typeof held> | undefined, () => Promise<unknown>, string | null][] = [
      ['build (panel, build_model)', held('build_model', ['edit_model', 'build_shed', 'build_footbridge', 'build_building']), () => build(held('build_model', ['edit_model', 'build_shed', 'build_footbridge', 'build_building'])), 'edit_model'],
      ['edit (panel, edit_model)', undefined, () => buildModel(SERVICE, 'más alto', 'es', '2d', undefined, snapshot, undefined, undefined, undefined, { spend: held('edit_model', ['edit_model']) }), 'edit_model'],
      ['fix of solver issues (panel, edit_model)', undefined, () => buildModel(SERVICE, 'Fix the solver issues in this model', 'es', '2d', undefined, snapshot, undefined, diagnostics, undefined, { spend: held('edit_model', ['edit_model']) }), 'edit_model'],
      ['ask (panel, chat)', undefined, () => ask(held('chat', ['chat'])), 'chat'],
      ['images in the panel (read_plan)', undefined, () => buildModel(SERVICE, 'leé este plano', 'es', '2d', undefined, undefined, undefined, undefined, undefined, { images: [image], spend: held('read_plan', ['read_dxf', 'read_pdf', 'read_image', 'edit_model']) }), 'read_image'],
      ['AI review of results', undefined, () => reviewModel(SERVICE, { maxMoment: 1 } as never, 'es'), null],
      ['diagnostic explanation', undefined, () => explainDiagnostic(SERVICE, 'MECHANISM', 'error', 'mechanism', 'es'), null],
      ['results interpretation', undefined, () => interpretResults(SERVICE, { maxMoment: 12 }, '¿Es razonable?', 'es'), null],
      ['plan reading workspace (PDF, DXF, image)', undefined, () => readPlan(SERVICE, image, '', 'es', ''), null],
      ['plan reading edit', undefined, () => editPlanReading(SERVICE, 'digest', 'mové el eje', 'es'), null],
      ['build without a hold', undefined, () => build(), null],
    ];
    for (const [name, , call, operation] of cases) {
      const before = calls.length;
      if (operation === null) {
        await expect(call(), name).rejects.toBeInstanceOf(SpendNotCovered);
        expect(calls.length, name).toBe(before);
      } else {
        await call().catch(() => undefined);
        const sent = calls.slice(before);
        expect(sent.length, name).toBeGreaterThan(0);
        expect(sent.every((c) => new URL(c.url).pathname === '/api/v1/billing/sandbox/ai/chat/completions'), name).toBe(true);
        expect(sent[0].headers.get('x-stabileo-ai-operation'), name).toBe(operation);
      }
    }
    expect(calls.filter((c) => new URL(c.url).pathname === '/api/v1/ai/chat/completions')).toHaveLength(0);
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
