import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { method: string; path: string; body?: unknown }[] = [];
const replies = vi.hoisted(() => ({ handler: (_m: string, _p: string, _b?: unknown): unknown => ({}) }));

vi.mock('../../api/client', async (orig) => {
  const actual = await orig<typeof import('../../api/client')>();
  return {
    ...actual,
    request: vi.fn(async (method: string, path: string, opts?: { body?: unknown }) => {
      calls.push({ method, path, body: opts?.body });
      return replies.handler(method, path, opts?.body);
    }),
  };
});

const { abandon, guarded } = await import('../spend-guard');
const { ApiError } = await import('../../api/client');
const { AiProviderError } = await import('../providers/types');

let n = 0;
const estimate = (over = {}) => ({ quote_id: `q${++n}`, model: 'anthropic/claude-sonnet-5.5', micros: 2_390_000, operation: 'build_model', p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, alternatives: [], ...over });
const hold = { id: 'h1', model: 'anthropic/claude-sonnet-5.5', operation: 'build_model', covers: ['edit_model', 'build_shed'], status: 'open' };

function serve(routes: Record<string, (body?: unknown) => unknown>) {
  replies.handler = (method, path, body) => {
    const key = Object.keys(routes).find((k) => {
      const [m, suffix] = k.includes(' ') ? k.split(' ') : [null, k];
      return (m === null || m === method) && path.endsWith(suffix);
    });
    if (!key) throw new Error(`unexpected ${method} ${path}`);
    return routes[key](body);
  };
}

const paths = () => calls.map((c) => `${c.method} ${c.path.replace('/api/v1/billing/spend', '')}`);

beforeEach(() => {
  calls.length = 0;
  n = 0;
});

describe('spend guard', () => {
  it('off, the work runs as before with no hold and no call to the control', async () => {
    const run = vi.fn(async () => 'answer');
    const out = await guarded({ control: 'off', operation: 'chat', key: 'k-off', confirm: async () => true, run });
    expect(out).toEqual({ status: 'disabled', value: 'answer' });
    expect(run).toHaveBeenCalledWith(null);
    expect(calls).toEqual([]);
  });

  it('on but the control fails (500, 404, network, sandbox only), nothing runs', async () => {
    for (const failure of [new ApiError(500, 'internal', 'x'), new ApiError(404, 'not_found', 'x'), new TypeError('offline'), new ApiError(403, 'spend_controls_sandbox_only', 'x')]) {
      serve({ 'POST /estimates': () => { throw failure; } });
      const run = vi.fn();
      const out = await guarded({ control: 'on', operation: 'chat', key: `k-${String(failure)}`, confirm: async () => true, run });
      expect(out.status).toBe('unavailable');
      expect(run).not.toHaveBeenCalled();
    }
  });

  it('confirms the quote it shows, reserves that quote, runs on the hold and closes it completed', async () => {
    const e = estimate();
    serve({ 'POST /estimates': () => ({ data: e }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    const confirm = vi.fn(async () => true);
    const run = vi.fn(async () => 'built');
    const out = await guarded({ control: 'on', operation: 'build_model', key: 'k-ok', confirm, run });
    expect(out).toMatchObject({ status: 'ran', value: 'built', hold: { id: 'h1', model: hold.model } });
    expect(confirm).toHaveBeenCalledWith(e);
    expect(calls[1].body).toEqual({ quote_id: e.quote_id, idempotency_key: 'k-ok', confirm: e.quote_id });
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ intent: 'k-ok', hold: { id: 'h1', model: hold.model, operation: 'build_model', covers: hold.covers } }));
    expect(calls.at(-1)?.body).toEqual({ outcome: 'completed' });
  });

  it('a declined confirmation reserves nothing; a refusal comes back with its reason', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate() }) });
    const declined = await guarded({ control: 'on', operation: 'build_model', key: 'k-no', confirm: async () => false, run: vi.fn() });
    expect(declined.status).toBe('declined');
    expect(paths()).toEqual(['POST /estimates']);

    serve({ 'POST /estimates': () => ({ data: estimate({ fits: false, blocked_by: 'monthly_cap' }) }) });
    expect(await guarded({ control: 'on', operation: 'build_model', key: 'k-cap', confirm: async () => true, run: vi.fn() })).toMatchObject({ status: 'refused', reason: 'monthly_cap' });
  });

  it('a stale quote is priced again and confirmed again before anything is reserved', async () => {
    let first = true;
    serve({
      'POST /estimates': () => ({ data: estimate() }),
      'POST /reservations': () => {
        if (first) { first = false; throw new ApiError(409, 'quote_stale', 'x'); }
        return { data: hold };
      },
      '/h1/close': () => ({ data: {} }),
    });
    const confirm = vi.fn(async () => true);
    const out = await guarded({ control: 'on', operation: 'build_model', key: 'k-stale', confirm, run: async () => 1 });
    expect(out.status).toBe('ran');
    expect(confirm).toHaveBeenCalledTimes(2);
    const reservations = calls.filter((c) => c.path.endsWith('/reservations')).map((c) => (c.body as { quote_id: string }).quote_id);
    expect(reservations).toEqual(['q1', 'q2']);
  });

  it('a lost reservation answer is retried once with the same key; still unknown, it is uncertain and nothing runs', async () => {
    let tries = 0;
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => { tries++; if (tries === 1) throw new TypeError('reset'); return { data: hold }; }, '/h1/close': () => ({ data: {} }) });
    expect((await guarded({ control: 'on', operation: 'chat', key: 'k-lost', confirm: async () => true, run: async () => 1 })).status).toBe('ran');
    const keys = calls.filter((c) => c.path.endsWith('/reservations')).map((c) => (c.body as { idempotency_key: string }).idempotency_key);
    expect(keys).toEqual(['k-lost', 'k-lost']);

    calls.length = 0;
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => { throw new TypeError('reset'); } });
    const run = vi.fn();
    expect(await guarded({ control: 'on', operation: 'chat', key: 'k-gone', confirm: async () => true, run })).toEqual({ status: 'uncertain' });
    expect(run).not.toHaveBeenCalled();
  });

  it('a run that fails closes the hold as failed, an aborted one as cancelled, and the error reaches the caller', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    await expect(guarded({ control: 'on', operation: 'chat', key: 'k-fail', confirm: async () => true, run: async () => { throw new Error('model said no'); } })).rejects.toThrow('model said no');
    expect(calls.at(-1)?.body).toEqual({ outcome: 'failed' });
    await expect(guarded({ control: 'on', operation: 'chat', key: 'k-abort', confirm: async () => true, run: async () => { throw new DOMException('stop', 'AbortError'); } })).rejects.toThrow('stop');
    expect(calls.at(-1)?.body).toEqual({ outcome: 'cancelled' });
  });

  it('a hold that is already closed is not run again', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: { ...hold, status: 'settled' } }) });
    const run = vi.fn();
    expect(await guarded({ control: 'on', operation: 'chat', key: 'k-closed', confirm: async () => true, run })).toMatchObject({ status: 'closed', holdStatus: 'settled' });
    expect(run).not.toHaveBeenCalled();
  });

  it('an unreadable configuration runs nothing and asks nothing', async () => {
    const run = vi.fn();
    expect(await guarded({ control: 'unknown', operation: 'build_model', key: 'k-unknown', confirm: async () => true, run })).toEqual({ status: 'unavailable', reason: 'config' });
    expect(run).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("each call of a run gets the intent's key and its order, so the same intent run again uses the same step keys", async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    const steps: string[] = [];
    await guarded({ control: 'on', operation: 'build_model', key: 'intent-1', confirm: async () => true, run: async (r) => { steps.push(r!.nextStep(), r!.nextStep()); return 1; } });
    expect(steps).toEqual(['intent-1:1', 'intent-1:2']);
  });

  it('a run cut off mid-step keeps its hold open; the same intent looks it up and runs on it with the same step keys, without a new quote or confirmation', async () => {
    const steps: string[] = [];
    serve({ 'POST /estimates': () => ({ data: estimate() }), 'POST /reservations': () => ({ data: hold }) });
    const cut = await guarded({ control: 'on', operation: 'build_model', key: 'intent-cut', confirm: async () => true, run: async (r) => { steps.push(r!.nextStep()); throw new AiProviderError('connection'); } });
    expect(cut).toMatchObject({ status: 'interrupted', hold: { id: 'h1' } });
    expect(paths()).toEqual(['POST /estimates', 'POST /reservations']);

    calls.length = 0;
    serve({ 'GET /reservations?idempotency_key=intent-cut': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    const confirm = vi.fn(async () => true);
    const again = await guarded({ control: 'on', operation: 'build_model', key: 'intent-cut', resume: true, confirm, run: async (r) => { steps.push(r!.nextStep()); return 'built'; } });
    expect(again).toMatchObject({ status: 'ran', value: 'built', estimate: null });
    expect(confirm).not.toHaveBeenCalled();
    expect(steps).toEqual(['intent-cut:1', 'intent-cut:1']);
    expect(paths()).toEqual(['GET /reservations?idempotency_key=intent-cut', 'POST /reservations/h1/close']);
  });

  it('a session lost mid-run (401) also keeps the hold for the same intent', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }) });
    const out = await guarded({ control: 'on', operation: 'chat', key: 'intent-401', confirm: async () => true, run: async () => { throw Object.assign(new Error('session'), { name: 'AiServiceError', status: 401 }); } });
    expect(out.status).toBe('interrupted');
    expect(paths()).not.toContain('POST /reservations/h1/close');
  });

  it('a retried intent whose hold is closed, unknown or missing: not run again, not run blind, priced afresh', async () => {
    serve({ 'GET /reservations?idempotency_key=k-done': () => ({ data: { ...hold, status: 'settled' } }) });
    const run = vi.fn();
    expect(await guarded({ control: 'on', operation: 'chat', key: 'k-done', resume: true, confirm: async () => true, run })).toMatchObject({ status: 'closed', holdStatus: 'settled' });

    serve({ 'GET /reservations?idempotency_key=k-dark': () => { throw new TypeError('offline'); } });
    expect(await guarded({ control: 'on', operation: 'chat', key: 'k-dark', resume: true, confirm: async () => true, run })).toEqual({ status: 'uncertain' });
    expect(run).not.toHaveBeenCalled();

    calls.length = 0;
    serve({ 'GET /reservations?idempotency_key=k-new': () => { throw new ApiError(404, 'not_found', 'x'); }, 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    expect((await guarded({ control: 'on', operation: 'chat', key: 'k-new', resume: true, confirm: async () => true, run: async () => 1 })).status).toBe('ran');
    expect(paths()).toEqual(['GET /reservations?idempotency_key=k-new', 'POST /estimates', 'POST /reservations', 'POST /reservations/h1/close']);
  });

  it('cancelled while the confirmation is open: nothing is reserved', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate() }) });
    const ac = new AbortController();
    const out = await guarded({ control: 'on', operation: 'build_model', key: 'k-cancel', signal: ac.signal, confirm: async () => { ac.abort(); return false; }, run: vi.fn() });
    expect(out).toEqual({ status: 'cancelled' });
    expect(paths()).toEqual(['POST /estimates']);
  });

  it('two genuine intents reserve twice; letting go of a kept intent closes its open hold as cancelled, and leaves a closed one alone', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    await guarded({ control: 'on', operation: 'chat', key: 'intent-a', confirm: async () => true, run: async () => 1 });
    await guarded({ control: 'on', operation: 'chat', key: 'intent-b', confirm: async () => true, run: async () => 1 });
    expect(calls.filter((c) => c.method === 'POST' && c.path.endsWith('/reservations')).map((c) => (c.body as { idempotency_key: string }).idempotency_key)).toEqual(['intent-a', 'intent-b']);

    calls.length = 0;
    serve({ 'GET /reservations?idempotency_key=intent-open': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    await abandon('intent-open');
    expect(calls.at(-1)).toMatchObject({ path: '/api/v1/billing/spend/reservations/h1/close', body: { outcome: 'cancelled' } });

    calls.length = 0;
    serve({ 'GET /reservations?idempotency_key=intent-done': () => ({ data: { ...hold, status: 'released' } }) });
    await abandon('intent-done');
    expect(paths()).toEqual(['GET /reservations?idempotency_key=intent-done']);
  });

  it('a double click shares one outcome and one reservation', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    const run = vi.fn(async () => 1);
    const [a, b] = await Promise.all([1, 2].map(() => guarded({ control: 'on', operation: 'chat', key: 'k-dbl', confirm: async () => true, run })));
    expect(a).toBe(b);
    expect(run).toHaveBeenCalledTimes(1);
    expect(calls.filter((c) => c.path.endsWith('/reservations'))).toHaveLength(1);
  });
});
