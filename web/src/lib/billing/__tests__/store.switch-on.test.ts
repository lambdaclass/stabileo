import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingAccount, BillingOrder, BillingProduct } from '../../api/billing';

const api = vi.hoisted(() => ({
  config: vi.fn(),
  catalog: vi.fn(),
  account: vi.fn(),
  credits: vi.fn(),
  transactions: vi.fn(),
  checkout: vi.fn(),
  refresh: vi.fn(),
  cancel: vi.fn(),
  reactivate: vi.fn(),
  change: vi.fn(),
  paymentMethod: vi.fn(),
  portal: vi.fn(),
  receipt: vi.fn(),
  simulatePay: vi.fn(),
}));
const paddle = vi.hoisted(() => ({ openPaddleCheckout: vi.fn() }));

vi.mock('../../api/billing', () => ({ billingApi: api }));
vi.mock('../paddle', () => paddle);
vi.mock('../../store/auth.svelte', () => ({ authStore: { isAuthenticated: true } }));

const { billingStore } = await import('../store.svelte');

const pro: BillingProduct = {
  id: 'p-pro', key: 'pro', kind: 'plan', name: 'Stabileo Pro', description: null, entitlements: { ai_service: true }, position: 1,
  price: { id: 'price-pro', product_id: 'p-pro', version: 1, currency: 'USD', unit_amount: 2000, interval: 'month', interval_count: 1, credits: 1000, credit_expiry: 'period_end', region: null, is_active: true },
};
const pack: BillingProduct = { ...pro, id: 'p-500', key: 'credits_500', kind: 'credit_pack', price: { ...pro.price!, id: 'price-500', unit_amount: 1000, interval: null, credits: 500 } };
const free: BillingProduct = { ...pro, id: 'p-free', key: 'free', price: null };

const order = (status: BillingOrder['status']): BillingOrder => ({ id: 'order-1', kind: 'credit_pack', status, external_id: 'txn_1', checkout_url: null, price_id: 'price-500', inserted_at: '2026-12-17T00:00:00Z' });

const account: BillingAccount = {
  mode: 'test', sandbox: true, provider: 'simulated', plan: 'free', subscription: null, entitlements: {},
  credits: { balance_micros: 0, by_origin: { subscription: 0, purchase: 0, welcome: 0, promo: 0, admin: 0, compensation: 0, legacy: 0 }, expiring: [] },
  live_credits: null,
};

beforeEach(() => {
  vi.useFakeTimers();
  Object.values(api).forEach((fn) => fn.mockReset());
  paddle.openPaddleCheckout.mockReset();
  api.config.mockResolvedValue({ enabled: true, mode: 'test', sandbox: true, client: { provider: 'simulated', environment: 'simulated' } });
  api.catalog.mockResolvedValue({ mode: 'test', products: [free, pro, pack] });
  api.account.mockResolvedValue(account);
  billingStore.config = null;
  billingStore.flow = { step: 'idle' };
});

afterEach(() => {
  billingStore.stopPolling();
  vi.useRealTimers();
});

describe('billing store', () => {
  it('loads the config, the offer and the account when shown', async () => {
    billingStore.show('plans');
    await vi.waitFor(() => expect(billingStore.loading).toBe(false));
    expect(billingStore.open).toBe(true);
    expect(billingStore.plans.map((p) => p.key)).toEqual(['free', 'pro']);
    expect(billingStore.packs.map((p) => p.key)).toEqual(['credits_500']);
    expect(billingStore.sandbox).toBe(true);
    expect(billingStore.account?.plan).toBe('free');
  });

  it('a simulated purchase goes confirm → simulated → done, and only the server says it was paid', async () => {
    await billingStore.load();
    billingStore.choose(pack);
    expect(billingStore.flow).toMatchObject({ step: 'confirm', change: false });

    api.checkout.mockResolvedValue({ order: order('open'), client: { provider: 'simulated', environment: 'simulated' } });
    await billingStore.confirm();
    expect(api.checkout).toHaveBeenCalledWith('price-500');
    expect(billingStore.flow.step).toBe('simulated');

    api.simulatePay.mockResolvedValue(order('completed'));
    await billingStore.simulatePay('4242 4242 4242 4242', 'AR');
    expect(api.simulatePay).toHaveBeenCalledWith('order-1', '4242 4242 4242 4242', 'AR');
    expect(billingStore.flow.step).toBe('done');
    expect(api.account).toHaveBeenCalledTimes(2);
  });

  it('a declined card leaves the order open to pay again', async () => {
    await billingStore.load();
    billingStore.choose(pack);
    api.checkout.mockResolvedValue({ order: order('open'), client: { provider: 'simulated', environment: 'simulated' } });
    await billingStore.confirm();
    api.simulatePay.mockResolvedValue(order('open'));
    await billingStore.simulatePay('4000 0000 0000 0002', 'US');
    expect(billingStore.flow.step).toBe('declined');

    api.simulatePay.mockResolvedValue(order('completed'));
    await billingStore.simulatePay('4242 4242 4242 4242', 'US');
    expect(billingStore.flow.step).toBe('done');
  });

  it('with Paddle it opens the overlay for the order transaction and polls the backend until paid', async () => {
    api.config.mockResolvedValue({ enabled: true, mode: 'test', sandbox: true, client: { provider: 'paddle', environment: 'sandbox', client_token: 'test_abc' } });
    await billingStore.load();
    billingStore.choose(pack);
    api.checkout.mockResolvedValue({ order: order('open'), client: { provider: 'paddle', environment: 'sandbox', client_token: 'test_abc' } });
    api.refresh.mockResolvedValueOnce(order('open')).mockResolvedValueOnce(order('completed'));

    await billingStore.confirm();
    expect(paddle.openPaddleCheckout).toHaveBeenCalledWith(expect.objectContaining({ token: 'test_abc', environment: 'sandbox', transactionId: 'txn_1' }));
    expect(billingStore.flow.step).toBe('waiting');

    await vi.advanceTimersByTimeAsync(3000);
    expect(billingStore.flow.step).toBe('waiting');
    await vi.advanceTimersByTimeAsync(3000);
    expect(api.refresh).toHaveBeenCalledWith('order-1');
    expect(billingStore.flow.step).toBe('done');
  });

  it('a plan change asks the backend to change, without a checkout', async () => {
    api.account.mockResolvedValue({ ...account, plan: 'pro', subscription: { id: 's', status: 'active', plan: 'pro', price: pro.price, current_period_start: null, current_period_end: null, cancel_at_period_end: false, started_at: null, canceled_at: null } });
    await billingStore.load();
    const richer = { ...pro, key: 'pro_plus', price: { ...pro.price!, id: 'price-plus' } };
    billingStore.choose(richer);
    expect(billingStore.flow).toMatchObject({ step: 'confirm', change: true });
    api.change.mockResolvedValue({});
    await billingStore.confirm();
    expect(api.change).toHaveBeenCalledWith('price-plus');
    expect(api.checkout).not.toHaveBeenCalled();
    expect(billingStore.flow.step).toBe('done');
  });

  it('an error from the checkout is shown and nothing is paid', async () => {
    await billingStore.load();
    billingStore.choose(pack);
    api.checkout.mockRejectedValue(new Error('billing_already_subscribed'));
    await billingStore.confirm();
    expect(billingStore.flow.step).toBe('error');
  });

  it('Paddle\'s default payment link (?_ptxn=) opens that transaction and cleans the address', async () => {
    api.config.mockResolvedValue({ enabled: true, mode: 'test', sandbox: true, client: { provider: 'paddle', environment: 'sandbox', client_token: 'test_abc' } });
    const replace = vi.fn();
    await billingStore.handleLanding({ search: '?_ptxn=txn_9&x=1', pathname: '/app', hash: '' } as Location, { state: null, replaceState: replace } as unknown as History);
    expect(replace).toHaveBeenCalledWith(null, '', '/app?x=1');
    expect(paddle.openPaddleCheckout).toHaveBeenCalledWith(expect.objectContaining({ transactionId: 'txn_9' }));
  });

  it('a payment link still opens with sales closed: a past-due plan can be paid', async () => {
    api.config.mockResolvedValue({ enabled: true, mode: 'live', sandbox: false, on_sale: false, client: { provider: 'paddle', environment: 'live', client_token: 'live_abc' } });
    api.account.mockResolvedValue({ ...account, can_buy: false });
    await billingStore.handleLanding({ search: '?_ptxn=txn_due', pathname: '/app', hash: '' } as Location, { state: null, replaceState: vi.fn() } as unknown as History);
    expect(paddle.openPaddleCheckout).toHaveBeenCalledWith(expect.objectContaining({ transactionId: 'txn_due', environment: 'live', token: 'live_abc' }));
  });

  it.each([[undefined, true], [true, true], [false, false]])('plans and packs keep their price, and offer buying unless can_buy is false (%s)', async (can_buy, buys) => {
    api.account.mockResolvedValue({ ...account, can_buy });
    await billingStore.load();
    const { render } = await import('svelte/server');
    const { default: BillingPlans } = await import('../../../components/billing/BillingPlans.svelte');
    const html = render(BillingPlans).body;
    expect(html).toContain('20');
    expect(html.includes('billing-choose-pro')).toBe(buys);
    expect(html.includes('billing-buy-credits_500')).toBe(buys);
    expect(html.includes('billing-sales-closed')).toBe(!buys);
  });

  it('?billing=account opens the account tab', async () => {
    billingStore.open = false;
    await billingStore.handleLanding({ search: '?billing=account', pathname: '/app', hash: '' } as Location, { state: null, replaceState: vi.fn() } as unknown as History);
    expect(billingStore.open).toBe(true);
    expect(billingStore.tab).toBe('account');
  });

  it('spending limits are offered in the sandbox only, and a link to them in live opens the plans', async () => {
    await billingStore.load();
    expect(billingStore.tabs).toEqual(['plans', 'account', 'spend', 'history']);

    api.config.mockResolvedValue({ enabled: true, mode: 'live', sandbox: false, client: { provider: 'paddle', environment: 'live', client_token: 'live_abc' } });
    await billingStore.handleLanding({ search: '?billing=spend', pathname: '/app', hash: '' } as Location, { state: null, replaceState: vi.fn() } as unknown as History);
    expect(billingStore.tabs).toEqual(['plans', 'account', 'history']);
    expect(billingStore.tab).toBe('plans');
  });

  it('a checkout canceled at the provider closes, without the simulator\'s cards', async () => {
    api.config.mockResolvedValue({ enabled: true, mode: 'live', sandbox: false, client: { provider: 'paddle', environment: 'live', client_token: 'live_abc' } });
    await billingStore.load();
    billingStore.choose(pro);
    api.checkout.mockResolvedValue({ order: order('open'), client: { provider: 'paddle', environment: 'live', client_token: 'live_abc' } });
    await billingStore.confirm();
    api.refresh.mockResolvedValue(order('canceled'));
    await billingStore.check();
    expect(billingStore.flow.step).toBe('closed');
  });

  it('nothing is offered when the deployment has billing off', async () => {
    api.config.mockResolvedValue({ enabled: false, mode: 'test', sandbox: true, client: null });
    await billingStore.load();
    expect(billingStore.available).toBe(false);
    expect(api.catalog).not.toHaveBeenCalled();
  });
});
