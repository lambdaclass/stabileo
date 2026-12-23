import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingAccount } from '../../api/billing';

const api = vi.hoisted(() => ({ config: vi.fn(), account: vi.fn() }));
const auth = vi.hoisted(() => ({ isAuthenticated: true, account: { id: 'acc-a' } as { id: string } | null }));
vi.mock('../../api/billing', () => ({ billingApi: api }));
vi.mock('../paddle', () => ({ openPaddleCheckout: vi.fn() }));
vi.mock('../../store/auth.svelte', () => ({ authStore: auth }));

const { billingStore } = await import('../store.svelte');
const { SYNC_EVERY_MS } = await import('../sync');

const withBalance = (credits: number): BillingAccount => ({
  mode: 'test', sandbox: true, provider: 'simulated', plan: 'pro', subscription: null, entitlements: {},
  credits: { balance_micros: credits * 10_000, by_origin: { subscription: 0, purchase: 0, welcome: 0, promo: 0, admin: 0, compensation: 0, legacy: 0 }, expiring: [] },
  live_credits: null,
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function page(visible = true) {
  const target = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: visible ? 'visible' : 'hidden' });
  return { target, doc, show: () => { doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); }, hide: () => { doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); } };
}

beforeEach(() => {
  vi.useFakeTimers();
  api.config.mockReset();
  api.account.mockReset();
  api.config.mockResolvedValue({ enabled: true, mode: 'test', sandbox: true, client: { provider: 'simulated', environment: 'simulated' } });
  auth.isAuthenticated = true;
  auth.account = { id: 'acc-a' };
  billingStore.config = { enabled: true, mode: 'test', sandbox: true, client: null } as never;
  billingStore.account = withBalance(1497.1951);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the balance on screen follows the server while someone is looking at it', () => {
  it('a refund made elsewhere shows when the app gets the focus back, without a reload', async () => {
    const p = page();
    api.account.mockResolvedValue(withBalance(997.1951));
    const release = billingStore.watch(p);
    p.target.dispatchEvent(new Event('focus'));
    await vi.waitFor(() => expect(billingStore.account?.credits.balance_micros).toBe(9_971_951));
    release();
  });

  it('while visible it asks again every so often; hidden it does not; several watchers share one timer and one request', async () => {
    const p = page();
    api.account.mockResolvedValue(withBalance(997.1951));
    const first = billingStore.watch(p);
    const second = billingStore.watch(p);
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS);
    expect(api.account).toHaveBeenCalledTimes(1);
    p.hide();
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS * 3);
    expect(api.account).toHaveBeenCalledTimes(1);
    p.show();
    await vi.advanceTimersByTimeAsync(0);
    expect(api.account).toHaveBeenCalledTimes(2);
    first();
    second();
  });

  it('focus and visibility together while a request is out send no second one', async () => {
    const p = page();
    const slow = deferred<BillingAccount>();
    api.account.mockReturnValueOnce(slow.promise);
    const release = billingStore.watch(p);
    p.target.dispatchEvent(new Event('focus'));
    p.show();
    p.target.dispatchEvent(new Event('focus'));
    expect(api.account).toHaveBeenCalledTimes(1);
    slow.resolve(withBalance(997.1951));
    await vi.waitFor(() => expect(billingStore.account?.credits.balance_micros).toBe(9_971_951));
    release();
  });

  it('when the last watcher leaves, nothing keeps running', async () => {
    const p = page();
    api.account.mockResolvedValue(withBalance(1));
    const release = billingStore.watch(p);
    release();
    release();
    expect(vi.getTimerCount()).toBe(0);
    p.target.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(SYNC_EVERY_MS * 2);
    expect(api.account).not.toHaveBeenCalled();
  });

  it('an older answer never overwrites a newer one', async () => {
    const old = deferred<BillingAccount>();
    const fresh = deferred<BillingAccount>();
    api.account.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise);
    const a = billingStore.refreshAccount();
    const b = billingStore.refreshAccount();
    fresh.resolve(withBalance(997.1951));
    await b;
    old.resolve(withBalance(1497.1951));
    await a;
    expect(billingStore.account?.credits.balance_micros).toBe(9_971_951);
  });

  it("an answer for the account signed in before is not shown to the next one", async () => {
    const late = deferred<BillingAccount>();
    api.account.mockReturnValueOnce(late.promise);
    billingStore.account = null;
    const pending = billingStore.refreshAccount();
    auth.account = { id: 'acc-b' };
    late.resolve(withBalance(1497.1951));
    await pending;
    expect(billingStore.account).toBeNull();
  });
});
