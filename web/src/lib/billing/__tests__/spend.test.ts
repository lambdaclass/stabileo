import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';

const api = vi.hoisted(() => ({
  summary: vi.fn(),
  history: vi.fn(),
  estimate: vi.fn(),
  reserve: vi.fn(),
  close: vi.fn(),
  simulate: vi.fn(),
  setLimits: vi.fn(),
}));
vi.mock('../../api/spend', () => ({ spendApi: api }));

const { spendStore } = await import('../spend.svelte');

const estimate = { quote_id: 'q1', quote_expires_at: '2027-01-01T00:15:00Z', model: 'anthropic/claude-sonnet-5.5', micros: 2_390_000, operation: 'build_model', tier: 'intermedio', sheets: null, p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, available_micros: 10_000_000, alternatives: [] };
const hold = (over = {}) => ({ id: 'h1', operation: 'build_model', idempotency_key: 'k', reserved_micros: 2_390_000, consumed_micros: 0, status: 'open', ...over });

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.summary.mockResolvedValue({ limits: {}, warnings: [] });
  api.history.mockResolvedValue([]);
  api.estimate.mockResolvedValue(estimate);
  spendStore.reset();
});

describe('spend store', () => {
  it('reserves the quote, never an amount; above the threshold it confirms that quote with the same key', async () => {
    await spendStore.estimateNow();
    api.reserve.mockRejectedValueOnce(new ApiError(409, 'confirmation_required', 'confirm', { quote_id: 'q1' } as never));
    await spendStore.run();
    expect(spendStore.step).toBe('confirm');
    const first = api.reserve.mock.calls[0][0];
    expect(first).toEqual({ quote_id: 'q1', idempotency_key: first.idempotency_key, confirm: undefined });

    api.reserve.mockResolvedValueOnce(hold());
    api.simulate.mockResolvedValueOnce(hold({ consumed_micros: 52_000, status: 'settled', steps: [] }));
    await spendStore.confirm();

    expect(api.reserve.mock.calls[1][0]).toEqual({ quote_id: 'q1', idempotency_key: first.idempotency_key, confirm: 'q1' });
    expect(Object.keys(api.reserve.mock.calls[1][0])).not.toContain('credits');
    expect(api.simulate).toHaveBeenCalledWith('h1');
    expect(spendStore.step).toBe('done');
    expect(spendStore.result?.used_micros).toBe(52_000);
  });

  it('a double click while running sends one reservation', async () => {
    await spendStore.estimateNow();
    let resolve!: (h: unknown) => void;
    api.reserve.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    api.simulate.mockResolvedValue(hold({ status: 'settled' }));
    const first = spendStore.run(true);
    const second = spendStore.run(true);
    resolve(hold());
    await Promise.all([first, second]);
    expect(api.reserve).toHaveBeenCalledTimes(1);
    expect(api.simulate).toHaveBeenCalledTimes(1);
  });

  it('a lost answer retried reuses the key; a hold already closed is not run again', async () => {
    await spendStore.estimateNow();
    api.reserve.mockRejectedValueOnce(new TypeError('network'));
    await spendStore.run(true);
    expect(spendStore.step).toBe('error');
    api.reserve.mockResolvedValueOnce(hold({ status: 'settled', consumed_micros: 52_000 }));
    await spendStore.run(true);
    expect(api.reserve.mock.calls[1][0].idempotency_key).toBe(api.reserve.mock.calls[0][0].idempotency_key);
    expect(api.simulate).not.toHaveBeenCalled();
    expect(spendStore.result?.used_micros).toBe(52_000);
  });

  it('a stale or used quote asks for a new estimate and a new intent', async () => {
    await spendStore.estimateNow();
    api.reserve.mockRejectedValueOnce(new ApiError(409, 'quote_stale', 'stale', { quoted_micros: 1, current_micros: 2 } as never));
    api.estimate.mockResolvedValueOnce({ ...estimate, quote_id: 'q2', micros: 2_500_000 });
    await spendStore.run(true);
    expect(spendStore.step).toBe('stale');
    expect(spendStore.estimate?.quote_id).toBe('q2');
    api.reserve.mockResolvedValueOnce(hold({ status: 'settled' }));
    await spendStore.run(true);
    expect(api.reserve.mock.calls[1][0].quote_id).toBe('q2');
    expect(api.reserve.mock.calls[1][0].idempotency_key).not.toBe(api.reserve.mock.calls[0][0].idempotency_key);
  });

  it('a refusal shows the reason and alternatives, and choosing another operation starts a new intent', async () => {
    await spendStore.estimateNow();
    api.reserve.mockRejectedValueOnce(new ApiError(422, 'spend_refused', 'no', { reason: 'available', alternatives: [{ kind: 'tier', tier: 'economico', p50_micros: 1, p95_micros: 2 }] } as never));
    await spendStore.run(true);
    expect(spendStore.step).toBe('refused');
    expect(spendStore.refusal?.reason).toBe('available');
    await spendStore.useAlternative({ kind: 'tier', tier: 'economico', p50_micros: 1, p95_micros: 2 });
    expect(spendStore.tier).toBe('economico');
    expect(api.estimate).toHaveBeenLastCalledWith({ operation: 'build_model', tier: 'economico', sheets: undefined });
  });

  it('without a quote (outside the sandbox) nothing is reserved', async () => {
    api.estimate.mockResolvedValueOnce({ ...estimate, quote_id: null });
    await spendStore.estimateNow();
    await spendStore.run(true);
    expect(api.reserve).not.toHaveBeenCalled();
  });

  it('limits save and re-estimate', async () => {
    api.setLimits.mockResolvedValueOnce({ limits: { monthly_cap_micros: 3_000_000 }, warnings: [] });
    await spendStore.saveLimits({ confirm_above_credits: 50, per_operation_cap_credits: null, monthly_cap_credits: 300 });
    expect(api.setLimits).toHaveBeenCalledWith({ confirm_above_credits: 50, per_operation_cap_credits: null, monthly_cap_credits: 300 });
    expect(api.estimate).toHaveBeenCalled();
  });
});
