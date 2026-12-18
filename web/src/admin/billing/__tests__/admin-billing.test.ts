import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  overview: vi.fn(),
  setPolicy: vi.fn(),
  subscriptions: vi.fn(),
  transactions: vi.fn(),
  adjustments: vi.fn(),
  events: vi.fn(),
  issues: vi.fn(),
  audit: vi.fn(),
  exportCsv: vi.fn(),
}));
const toast = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('../api', () => ({ adminBillingApi: api }));
vi.mock('../../admin-auth.svelte', () => ({ adminAuth: { call: <T>(fn: () => Promise<T>) => fn() } }));
vi.mock('../../admin-toast.svelte', () => ({ adminToast: toast }));

const { adminBilling } = await import('../admin-billing.svelte');

const overview = (role: 'viewer' | 'manager' | null) => ({
  enabled: true, provider: 'simulated', configured: true, problem: null, mode: 'test', live_allowed: false, simulator: true, role, policy: {}, policy_defaults: {},
});

beforeEach(() => {
  Object.values(api).forEach((fn) => fn.mockReset());
  toast.push.mockReset();
  adminBilling.reset();
});

describe('admin billing store', () => {
  it('loads the overview and takes the deployment mode', async () => {
    api.overview.mockResolvedValue(overview('viewer'));
    await adminBilling.load();
    expect(adminBilling.allowed).toBe(true);
    expect(adminBilling.manager).toBe(false);
    expect(adminBilling.mode).toBe('test');
    expect(adminBilling.period).toMatchObject({ mode: 'test' });
  });

  it('a manager changes test data, and live only when the build allows real money', async () => {
    api.overview.mockResolvedValue(overview('manager'));
    await adminBilling.load();
    expect(adminBilling.writable).toBe(true);
    adminBilling.mode = 'live';
    expect(adminBilling.writable).toBe(false);
    expect(adminBilling.manager).toBe(true);

    api.overview.mockResolvedValue({ ...overview('manager'), live_allowed: true });
    await adminBilling.load();
    adminBilling.mode = 'live';
    expect(adminBilling.writable).toBe(true);
  });

  it('a viewer never writes, in either mode', async () => {
    api.overview.mockResolvedValue(overview('viewer'));
    await adminBilling.load();
    expect(adminBilling.writable).toBe(false);
    adminBilling.mode = 'live';
    expect(adminBilling.writable).toBe(false);
  });

  it('an admin without the billing role is told so and nothing else loads', async () => {
    api.overview.mockResolvedValue(overview(null));
    await adminBilling.load();
    expect(adminBilling.allowed).toBe(false);
  });

  it('a sensitive change needs a reason and an explicit confirmation, and passes the reason on', async () => {
    api.setPolicy.mockResolvedValue({ spending_order: 'oldest_first' });

    expect(await adminBilling.change('  ', (r) => api.setPolicy({}, r))).toBeNull();
    expect(api.setPolicy).not.toHaveBeenCalled();
    expect(toast.push).toHaveBeenCalledOnce();

    const pending = adminBilling.change('monthly review', (r) => api.setPolicy({ spending_order: 'oldest_first' }, r));
    await vi.waitFor(() => expect(adminBilling.confirming).toBe(true));
    adminBilling.answer(true);
    expect(await pending).toEqual({ spending_order: 'oldest_first' });
    expect(api.setPolicy).toHaveBeenCalledWith({ spending_order: 'oldest_first' }, 'monthly review');
  });

  it('declining the confirmation changes nothing', async () => {
    const pending = adminBilling.change('a reason', (r) => api.setPolicy({}, r));
    await vi.waitFor(() => expect(adminBilling.confirming).toBe(true));
    adminBilling.answer(false);
    expect(await pending).toBeNull();
    expect(api.setPolicy).not.toHaveBeenCalled();
  });

  it('an error from the server is kept to show, not thrown', async () => {
    api.setPolicy.mockRejectedValue(new Error('finance_forbidden'));
    const pending = adminBilling.change('a reason', (r) => api.setPolicy({}, r));
    await vi.waitFor(() => expect(adminBilling.confirming).toBe(true));
    adminBilling.answer(true);
    expect(await pending).toBeNull();
    expect(adminBilling.error).toBeInstanceOf(Error);
  });
});
