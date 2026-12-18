import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';

const api = vi.hoisted(() => ({
  summary: vi.fn(),
  history: vi.fn(),
  estimate: vi.fn(),
  reserve: vi.fn(),
  consume: vi.fn(),
  release: vi.fn(),
  setLimits: vi.fn(),
}));
vi.mock('../../api/spend', () => ({ spendApi: api }));

const { spendStore } = await import('../spend.svelte');

const estimate = { operation: 'build_model', tier: 'intermedio', sheets: null, p50_micros: 1_309_000, p95_micros: 2_389_000, source: 'assumed', needs_confirmation: true, fits: true, blocked_by: null, available_micros: 10_000_000, alternatives: [] };
const hold = (over = {}) => ({ id: 'h1', operation: 'build_model', idempotency_key: 'k', reserved_micros: 2_390_000, consumed_micros: 0, status: 'open', ...over });

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  api.summary.mockResolvedValue({ limits: {}, warnings: [] });
  api.history.mockResolvedValue([]);
  api.estimate.mockResolvedValue(estimate);
  spendStore.reset();
});

describe('spend store', () => {
  it('above the threshold it asks to confirm, then confirms with the same key', async () => {
    await spendStore.estimateNow();
    api.reserve.mockRejectedValueOnce(new ApiError(409, 'confirmation_required', 'confirm', { credits_micros: 2_390_000 } as never));
    await spendStore.run();
    expect(spendStore.step).toBe('confirm');
    const firstKey = api.reserve.mock.calls[0][0].idempotency_key;

    api.reserve.mockResolvedValueOnce(hold());
    api.consume.mockResolvedValueOnce(hold({ consumed_micros: 1_310_000 }));
    api.release.mockResolvedValueOnce(hold({ consumed_micros: 1_310_000, status: 'released' }));
    await spendStore.confirm();

    expect(api.reserve.mock.calls[1][0]).toMatchObject({ idempotency_key: firstKey, confirmed: true, credits: 239 });
    expect(api.consume).toHaveBeenCalledWith('h1', 131, `${firstKey}:1`);
    expect(spendStore.step).toBe('done');
    expect(spendStore.result?.used_micros).toBe(1_310_000);
  });

  it('a double click while running sends one reservation', async () => {
    await spendStore.estimateNow();
    let resolve!: (h: unknown) => void;
    api.reserve.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    api.consume.mockResolvedValue(hold({ consumed_micros: 1_310_000 }));
    api.release.mockResolvedValue(hold({ status: 'released' }));
    const first = spendStore.run(true);
    const second = spendStore.run(true);
    resolve(hold());
    await Promise.all([first, second]);
    expect(api.reserve).toHaveBeenCalledTimes(1);
  });

  it('a lost answer retried reuses the key, so the server answers the same hold', async () => {
    await spendStore.estimateNow();
    api.reserve.mockRejectedValueOnce(new TypeError('network'));
    await spendStore.run(true);
    expect(spendStore.step).toBe('error');
    api.reserve.mockResolvedValueOnce(hold({ status: 'settled', consumed_micros: 2_390_000 }));
    await spendStore.run(true);
    expect(api.reserve.mock.calls[1][0].idempotency_key).toBe(api.reserve.mock.calls[0][0].idempotency_key);
    expect(api.consume).not.toHaveBeenCalled();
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
    api.reserve.mockResolvedValueOnce(hold({ status: 'settled' }));
    await spendStore.run(true);
    expect(api.reserve.mock.calls[1][0].idempotency_key).not.toBe(api.reserve.mock.calls[0][0].idempotency_key);
  });

  it('plan readings send their sheets', async () => {
    await spendStore.choose({ operation: 'read_plan', sheets: 12 });
    expect(api.estimate).toHaveBeenLastCalledWith({ operation: 'read_plan', tier: 'intermedio', sheets: 12 });
  });
});
