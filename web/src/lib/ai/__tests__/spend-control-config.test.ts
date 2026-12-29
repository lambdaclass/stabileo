import { beforeEach, describe, expect, it, vi } from 'vitest';

const flags = vi.hoisted(() => ({ billing: true, service: true }));
vi.mock('../../features', async (orig) => ({ ...(await orig<typeof import('../../features')>()), billing: () => flags.billing }));
vi.mock('../service.svelte', () => ({ aiService: { get active() { return flags.service; }, refresh: async () => undefined }, serviceBaseUrl: () => 'https://stabileo.test/api/v1/ai' }));
const config = vi.hoisted(() => vi.fn());
vi.mock('../../api/billing', () => ({ billingApi: { config: () => config() } }));
const { ApiError } = await import('../../api/client');

const { billingStore } = await import('../../billing/store.svelte');
const { controlFrom, spendControlState } = await import('../spend-control.svelte');
const { guarded } = await import('../spend-guard');

const valid = { enabled: true, mode: 'test', sandbox: true, client: null };

beforeEach(() => {
  flags.billing = true;
  flags.service = true;
  billingStore.config = null;
  config.mockReset();
});

async function attempt() {
  const control = await spendControlState();
  const run = vi.fn(async () => 'ran');
  const outcome = await guarded({ control, operation: 'build_model', key: `k-${Math.random()}`, confirm: async () => true, run });
  return { control, outcome, run };
}

describe('the AI panel reads spending control from the billing configuration', () => {
  it('a configuration that cannot be read, or reads as something else, is unknown: nothing runs, and the next try reads it again', async () => {
    const failures: (() => unknown)[] = [
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => Promise.reject(Object.assign(new Error('timeout'), { status: 0 })),
      () => Promise.reject(new ApiError(500, 'internal', 'down')),
      () => Promise.reject(new ApiError(401, 'missing_token', 'x')),
      () => Promise.reject(new ApiError(0, '', 'timeout')),
      () => Promise.resolve(undefined),
      () => Promise.resolve({ enabled: true }),
      () => Promise.resolve({ enabled: true, mode: 'staging', sandbox: true }),
      () => Promise.resolve({ enabled: 'yes', mode: 'test', sandbox: true }),
      () => Promise.resolve({ enabled: true, mode: 'live', sandbox: true }),
      () => Promise.resolve({ enabled: true, mode: 'test', sandbox: false, client: null }),
      () => Promise.resolve({ mode: 'live', sandbox: false, client: null }),
      () => Promise.reject(new ApiError(404, 'not_found', 'x')),
    ];
    for (const fail of failures) {
      config.mockImplementationOnce(fail);
      const { control, outcome, run } = await attempt();
      expect(control).toBe('unknown');
      expect(outcome).toEqual({ status: 'unavailable', reason: 'config' });
      expect(run).not.toHaveBeenCalled();
      expect(billingStore.config).toBeNull();
    }
    expect(config).toHaveBeenCalledTimes(failures.length);

    config.mockResolvedValueOnce(valid);
    expect(await spendControlState()).toBe('on');
  });

  it('off as before only on a trusted signal: built without billing, AI not from the service, or a valid configuration that says enabled: false or live, where the server bounds each request', async () => {
    flags.billing = false;
    expect((await attempt()).outcome).toEqual({ status: 'disabled', value: 'ran' });
    expect(config).not.toHaveBeenCalled();

    flags.billing = true;
    flags.service = false;
    expect(await spendControlState()).toBe('off');

    flags.service = true;
    for (const c of [{ ...valid, enabled: false }, { enabled: false, mode: 'live', sandbox: false, client: null }, { enabled: true, mode: 'live', sandbox: false, client: null }]) {
      billingStore.config = null;
      config.mockResolvedValueOnce(c);
      const { control, outcome, run } = await attempt();
      expect(control).toBe('off');
      expect(outcome.status).toBe('disabled');
      expect(run).toHaveBeenCalledWith(null);
    }
  });

  it('reads the configuration afresh for every decision: a stale cache never decides, and a 404 after an active state stops the run', async () => {
    billingStore.config = { ...valid, enabled: false } as never;
    config.mockResolvedValueOnce(valid);
    expect(await spendControlState()).toBe('on');
    config.mockRejectedValueOnce(new ApiError(404, 'not_found', 'x'));
    expect(await spendControlState()).toBe('unknown');
    expect(billingStore.config).toBeNull();
    config.mockRejectedValueOnce(new ApiError(401, 'missing_token', 'x'));
    expect(await spendControlState()).toBe('unknown');
    config.mockResolvedValueOnce(valid);
    expect(await spendControlState()).toBe('on');
    expect(config).toHaveBeenCalledTimes(4);
  });

  it('reads the fields strictly', () => {
    expect(controlFrom(valid)).toBe('on');
    expect(controlFrom({ ...valid, sandbox: false })).toBe('unknown');
    expect(controlFrom({ enabled: true, mode: 'live', sandbox: false })).toBe('off');
    expect(controlFrom({ enabled: true, mode: 'live', sandbox: true })).toBe('unknown');
    expect(controlFrom({ enabled: true, mode: 'live' })).toBe('unknown');
    expect(controlFrom({ enabled: false, mode: 'live', sandbox: false })).toBe('off');
    expect(controlFrom(null)).toBe('unknown');
    expect(controlFrom('on')).toBe('unknown');
  });
});
