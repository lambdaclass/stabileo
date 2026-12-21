import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingAccount, BillingProduct, BillingSubscription } from '../../api/billing';

const api = vi.hoisted(() => ({
  config: vi.fn(),
  catalog: vi.fn(),
  account: vi.fn(),
  cancel: vi.fn(),
  reactivate: vi.fn(),
  receipt: vi.fn(),
  portal: vi.fn(),
}));

vi.mock('../../api/billing', () => ({ billingApi: api }));
vi.mock('../paddle', () => ({ openPaddleCheckout: vi.fn() }));
vi.mock('../../store/auth.svelte', () => ({ authStore: { isAuthenticated: true, account: { id: 'acct-1' } } }));

const { billingStore } = await import('../store.svelte');

const pro: BillingProduct = {
  id: 'p-pro', key: 'pro', kind: 'plan', name: 'Stabileo Pro', description: null, entitlements: { ai_service: true }, position: 1,
  price: { id: 'price-pro', product_id: 'p-pro', version: 1, currency: 'USD', unit_amount: 2000, interval: 'month', interval_count: 1, credits: 1000, credit_expiry: 'period_end', region: null, is_active: true },
};
const sub = (cancel: boolean): BillingSubscription => ({
  id: 'sub-1', status: 'active', plan: 'pro', price: pro.price, current_period_start: '2026-12-21T04:30:51Z', current_period_end: '2027-01-21T04:30:51Z',
  cancel_at_period_end: cancel, started_at: '2026-12-21T04:30:51Z', canceled_at: null,
});
const account = (cancel: boolean): BillingAccount => ({
  mode: 'test', sandbox: true, provider: 'paddle', plan: 'pro', subscription: sub(cancel), entitlements: {},
  credits: { balance_micros: 15_000_000, by_origin: { subscription: 10_000_000, purchase: 5_000_000, welcome: 0, promo: 0, admin: 0, compensation: 0, legacy: 0 }, expiring: [] },
  live_credits: null,
});

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(api).forEach((fn) => fn.mockReset());
  billingStore.config = { enabled: true, mode: 'test', sandbox: true, client: { provider: 'paddle', environment: 'sandbox', client_token: null } } as never;
  billingStore.products = [pro];
  billingStore.account = account(false);
  billingStore.busy = false;
  billingStore.error = null;
  billingStore.dismissNotice();
});

afterEach(() => vi.useRealTimers());

describe('turning renewal off and back on', () => {
  it('says it was turned off only once the server answered with the change, with the plan and its end', async () => {
    let answer!: (s: BillingSubscription) => void;
    api.cancel.mockReturnValue(new Promise((r) => (answer = r)));
    api.account.mockResolvedValue(account(true));
    const done = billingStore.cancel();
    expect(billingStore.busy).toBe(true);
    expect(billingStore.notice).toBeNull();
    answer(sub(true));
    expect(await done).toBe(true);
    expect(billingStore.notice).toEqual({ kind: 'canceled', date: '2027-01-21T04:30:51Z', plan: 'Stabileo Pro' });
    expect(billingStore.account?.subscription?.cancel_at_period_end).toBe(true);
    expect(billingStore.busy).toBe(false);
  });

  it('a second click while the first is out sends nothing', async () => {
    api.cancel.mockResolvedValue(sub(true));
    api.account.mockResolvedValue(account(true));
    const first = billingStore.cancel();
    const second = billingStore.cancel();
    expect(await second).toBe(false);
    expect(await first).toBe(true);
    expect(api.cancel).toHaveBeenCalledTimes(1);
  });

  it('an error shows the error and no success, and leaves the plan as it was', async () => {
    api.cancel.mockRejectedValue(Object.assign(new Error('bad gateway'), { status: 502, code: 'billing_provider_error' }));
    expect(await billingStore.cancel()).toBe(false);
    expect(billingStore.notice).toBeNull();
    expect(billingStore.error).toBeTruthy();
    expect(billingStore.account?.subscription?.cancel_at_period_end).toBe(false);
    expect(api.account).not.toHaveBeenCalled();
  });

  it('an answer that does not show the change yet says it is pending, never done', async () => {
    api.cancel.mockResolvedValue(sub(false));
    api.account.mockResolvedValue(account(false));
    expect(await billingStore.cancel()).toBe(false);
    expect(billingStore.notice).toEqual({ kind: 'pending' });
  });

  it('the change confirmed but the account not read back: still says it was done, from the server\'s answer', async () => {
    api.cancel.mockResolvedValue(sub(true));
    api.account.mockRejectedValue(new Error('network'));
    expect(await billingStore.cancel()).toBe(true);
    expect(billingStore.notice).toEqual({ kind: 'canceled', date: '2027-01-21T04:30:51Z', plan: 'Stabileo Pro' });
    expect(billingStore.busy).toBe(false);
  });

  it('turning it back on confirms the same renewal date', async () => {
    billingStore.account = account(true);
    api.reactivate.mockResolvedValue(sub(false));
    api.account.mockResolvedValue(account(false));
    expect(await billingStore.reactivate()).toBe(true);
    expect(billingStore.notice).toEqual({ kind: 'reactivated', date: '2027-01-21T04:30:51Z', plan: 'Stabileo Pro' });
  });

  it('the notice goes away by itself, and closing it or acting again replaces it', async () => {
    api.cancel.mockResolvedValue(sub(true));
    api.account.mockResolvedValue(account(true));
    await billingStore.cancel();
    vi.advanceTimersByTime(7_999);
    expect(billingStore.notice).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(billingStore.notice).toBeNull();

    await billingStore.cancel();
    billingStore.dismissNotice();
    expect(billingStore.notice).toBeNull();
  });
});

describe('receipts and the portal open outside, even with the window blocked', () => {
  const fakeWindow = (tab: { opener: unknown; location: { href: string }; close: () => void } | null) => ({ open: vi.fn(() => tab) }) as unknown as Window;

  it('the receipt opens in the tab taken at the click, cut off from this page', async () => {
    const tab = { opener: {}, location: { href: '' }, close: vi.fn() };
    api.receipt.mockResolvedValue({ url: 'https://example.test/receipt.pdf' });
    await billingStore.openReceipt('txn-1', fakeWindow(tab));
    expect(api.receipt).toHaveBeenCalledWith('txn-1');
    expect(tab.location.href).toBe('https://example.test/receipt.pdf');
    expect(tab.opener).toBeNull();
    expect(billingStore.blockedLink).toBeNull();
  });

  it('a blocked window leaves the link to open by hand, never a silent nothing', async () => {
    api.portal.mockResolvedValue({ url: 'https://example.test/portal' });
    await billingStore.openPortal(fakeWindow(null));
    expect(billingStore.blockedLink).toBe('https://example.test/portal');
    billingStore.close();
    expect(billingStore.blockedLink).toBeNull();
  });

  it('a refused receipt closes the empty tab and shows the error', async () => {
    const tab = { opener: {}, location: { href: '' }, close: vi.fn() };
    api.receipt.mockRejectedValue(Object.assign(new Error('not found'), { status: 404, code: 'not_found' }));
    await billingStore.openReceipt('someone-else', fakeWindow(tab));
    expect(tab.close).toHaveBeenCalled();
    expect(billingStore.error).toBeTruthy();
    expect(tab.location.href).toBe('');
  });
});
