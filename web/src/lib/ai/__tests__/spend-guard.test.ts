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

const { guarded } = await import('../spend-guard');
const { ApiError } = await import('../../api/client');

let n = 0;
const estimate = (over = {}) => ({ quote_id: `q${++n}`, model: 'anthropic/claude-sonnet-5.5', micros: 2_390_000, operation: 'build_model', p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, alternatives: [], ...over });
const hold = { id: 'h1', model: 'anthropic/claude-sonnet-5.5', operation: 'build_model', status: 'open' };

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
    const out = await guarded({ enabled: false, operation: 'chat', key: 'k-off', confirm: async () => true, run });
    expect(out).toEqual({ status: 'disabled', value: 'answer' });
    expect(run).toHaveBeenCalledWith(null);
    expect(calls).toEqual([]);
  });

  it('on but the control fails (500, 404, network, sandbox only), nothing runs', async () => {
    for (const failure of [new ApiError(500, 'internal', 'x'), new ApiError(404, 'not_found', 'x'), new TypeError('offline'), new ApiError(403, 'spend_controls_sandbox_only', 'x')]) {
      serve({ 'POST /estimates': () => { throw failure; } });
      const run = vi.fn();
      const out = await guarded({ enabled: true, operation: 'chat', key: `k-${String(failure)}`, confirm: async () => true, run });
      expect(out.status).toBe('unavailable');
      expect(run).not.toHaveBeenCalled();
    }
  });

  it('confirms the quote it shows, reserves that quote, runs on the hold and closes it completed', async () => {
    const e = estimate();
    serve({ 'POST /estimates': () => ({ data: e }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    const confirm = vi.fn(async () => true);
    const run = vi.fn(async () => 'built');
    const out = await guarded({ enabled: true, operation: 'build_model', key: 'k-ok', confirm, run });
    expect(out).toMatchObject({ status: 'ran', value: 'built', hold: { id: 'h1', model: hold.model } });
    expect(confirm).toHaveBeenCalledWith(e);
    expect(calls[1].body).toEqual({ quote_id: e.quote_id, idempotency_key: 'k-ok', confirm: e.quote_id });
    expect(run).toHaveBeenCalledWith({ id: 'h1', model: hold.model, operation: 'build_model' });
    expect(calls.at(-1)?.body).toEqual({ outcome: 'completed' });
  });

  it('a declined confirmation reserves nothing; a refusal comes back with its reason', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate() }) });
    const declined = await guarded({ enabled: true, operation: 'build_model', key: 'k-no', confirm: async () => false, run: vi.fn() });
    expect(declined.status).toBe('declined');
    expect(paths()).toEqual(['POST /estimates']);

    serve({ 'POST /estimates': () => ({ data: estimate({ fits: false, blocked_by: 'monthly_cap' }) }) });
    expect(await guarded({ enabled: true, operation: 'build_model', key: 'k-cap', confirm: async () => true, run: vi.fn() })).toMatchObject({ status: 'refused', reason: 'monthly_cap' });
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
    const out = await guarded({ enabled: true, operation: 'build_model', key: 'k-stale', confirm, run: async () => 1 });
    expect(out.status).toBe('ran');
    expect(confirm).toHaveBeenCalledTimes(2);
    const reservations = calls.filter((c) => c.path.endsWith('/reservations')).map((c) => (c.body as { quote_id: string }).quote_id);
    expect(reservations).toEqual(['q1', 'q2']);
  });

  it('a lost reservation answer is retried once with the same key; still unknown, it is uncertain and nothing runs', async () => {
    let tries = 0;
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => { tries++; if (tries === 1) throw new TypeError('reset'); return { data: hold }; }, '/h1/close': () => ({ data: {} }) });
    expect((await guarded({ enabled: true, operation: 'chat', key: 'k-lost', confirm: async () => true, run: async () => 1 })).status).toBe('ran');
    const keys = calls.filter((c) => c.path.endsWith('/reservations')).map((c) => (c.body as { idempotency_key: string }).idempotency_key);
    expect(keys).toEqual(['k-lost', 'k-lost']);

    calls.length = 0;
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => { throw new TypeError('reset'); } });
    const run = vi.fn();
    expect(await guarded({ enabled: true, operation: 'chat', key: 'k-gone', confirm: async () => true, run })).toEqual({ status: 'uncertain' });
    expect(run).not.toHaveBeenCalled();
  });

  it('a run that fails closes the hold as failed, an aborted one as cancelled, and the error reaches the caller', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    await expect(guarded({ enabled: true, operation: 'chat', key: 'k-fail', confirm: async () => true, run: async () => { throw new Error('model said no'); } })).rejects.toThrow('model said no');
    expect(calls.at(-1)?.body).toEqual({ outcome: 'failed' });
    await expect(guarded({ enabled: true, operation: 'chat', key: 'k-abort', confirm: async () => true, run: async () => { throw new DOMException('stop', 'AbortError'); } })).rejects.toThrow('stop');
    expect(calls.at(-1)?.body).toEqual({ outcome: 'cancelled' });
  });

  it('a hold that is already closed is not run again', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: { ...hold, status: 'settled' } }) });
    const run = vi.fn();
    expect(await guarded({ enabled: true, operation: 'chat', key: 'k-closed', confirm: async () => true, run })).toEqual({ status: 'unavailable', reason: 'hold_settled' });
    expect(run).not.toHaveBeenCalled();
  });

  it('a double click shares one outcome and one reservation', async () => {
    serve({ 'POST /estimates': () => ({ data: estimate({ needs_confirmation: false }) }), 'POST /reservations': () => ({ data: hold }), '/h1/close': () => ({ data: {} }) });
    const run = vi.fn(async () => 1);
    const [a, b] = await Promise.all([1, 2].map(() => guarded({ enabled: true, operation: 'chat', key: 'k-dbl', confirm: async () => true, run })));
    expect(a).toBe(b);
    expect(run).toHaveBeenCalledTimes(1);
    expect(calls.filter((c) => c.path.endsWith('/reservations'))).toHaveLength(1);
  });
});
