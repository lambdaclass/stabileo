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

const estimate = (over = {}) => ({ operation: 'build_model', p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, alternatives: [], ...over });

beforeEach(() => {
  calls.length = 0;
});

describe('spend guard', () => {
  it('asks above the threshold, holds the high estimate, runs and releases', async () => {
    replies.handler = (_m, p) => (p.endsWith('/estimates') ? { data: estimate() } : p.endsWith('/reservations') ? { data: { id: 'h1' } } : { data: {} });
    const confirm = vi.fn(async () => true);
    const out = await guarded({ operation: 'build_model', key: 'intent-0001', confirm, run: async () => 'model' });
    expect(out).toMatchObject({ status: 'ran', value: 'model' });
    expect(confirm).toHaveBeenCalledOnce();
    expect(calls.map((c) => c.path)).toEqual(['/api/v1/billing/spend/estimates', '/api/v1/billing/spend/reservations', '/api/v1/billing/spend/reservations/h1/release']);
    expect(calls[1].body).toMatchObject({ credits: 239, idempotency_key: 'intent-0001', confirmed: true });
  });

  it('declined: nothing is held and nothing runs', async () => {
    replies.handler = () => ({ data: estimate() });
    const run = vi.fn(async () => 'x');
    const out = await guarded({ operation: 'build_model', key: 'intent-0002', confirm: async () => false, run });
    expect(out.status).toBe('declined');
    expect(run).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it('when it does not fit it says why and does not run', async () => {
    replies.handler = () => ({ data: estimate({ fits: false, blocked_by: 'monthly_cap' }) });
    const run = vi.fn(async () => 'x');
    const out = await guarded({ operation: 'read_plan', sheets: 20, key: 'intent-0003', confirm: async () => true, run });
    expect(out).toMatchObject({ status: 'refused', reason: 'monthly_cap' });
    expect(run).not.toHaveBeenCalled();
  });

  it('outside the sandbox, or offline, it gets out of the way and the work runs', async () => {
    for (const error of [new ApiError(403, 'spend_controls_sandbox_only', 'x'), new ApiError(0, 'network_error', 'x'), new ApiError(404, 'not_found', 'x')]) {
      replies.handler = () => { throw error; };
      const out = await guarded({ operation: 'chat', key: `intent-${error.code}`, confirm: async () => true, run: async () => 'answer' });
      expect(out).toEqual({ status: 'unguarded', value: 'answer' });
    }
  });

  it('a double click with the same key runs once', async () => {
    replies.handler = (_m, p) => (p.endsWith('/estimates') ? { data: estimate({ needs_confirmation: false }) } : { data: { id: 'h2' } });
    const run = vi.fn(async () => 'once');
    const [a, b] = await Promise.all([1, 2].map(() => guarded({ operation: 'chat', key: 'intent-0005', confirm: async () => true, run })));
    expect(run).toHaveBeenCalledOnce();
    expect(a).toEqual(b);
  });

  it('a failing run still releases its hold', async () => {
    replies.handler = (_m, p) => (p.endsWith('/estimates') ? { data: estimate({ needs_confirmation: false }) } : { data: { id: 'h3' } });
    await expect(guarded({ operation: 'chat', key: 'intent-0006', confirm: async () => true, run: async () => { throw new Error('model failed'); } })).rejects.toThrow('model failed');
    expect(calls.at(-1)?.path).toBe('/api/v1/billing/spend/reservations/h3/release');
  });
});
