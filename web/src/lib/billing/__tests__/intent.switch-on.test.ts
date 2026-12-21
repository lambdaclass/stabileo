import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ isAuthenticated: false, account: null }));
vi.mock('../../api/billing', () => ({ billingApi: { config: vi.fn(), catalog: vi.fn(), account: vi.fn() } }));
vi.mock('../paddle', () => ({ openPaddleCheckout: vi.fn() }));
vi.mock('../../store/auth.svelte', () => ({ authStore: auth }));

const { billingStore } = await import('../store.svelte');

class Memory implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(k: string) { return this.data.get(k) ?? null; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  removeItem(k: string) { this.data.delete(k); }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

beforeEach(() => {
  vi.useRealTimers();
  auth.isAuthenticated = false;
});

describe('the wish to see plans survives signing in', () => {
  it('opening plans while signed out remembers it once, and it is taken once', () => {
    const storage = new Memory();
    billingStore.rememberIntent('plans', storage);
    expect(billingStore.takeIntent(storage)).toBe('plans');
    expect(billingStore.takeIntent(storage)).toBeNull();
  });

  it('a wish older than half an hour is dropped', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
    const storage = new Memory();
    billingStore.rememberIntent('account', storage);
    vi.setSystemTime(new Date('2026-12-21T10:31:00Z'));
    expect(billingStore.takeIntent(storage)).toBeNull();
  });

  it('anything unreadable or naming no tab is ignored', () => {
    const storage = new Memory();
    storage.setItem('stabileo-billing-intent', '{nope');
    expect(billingStore.takeIntent(storage)).toBeNull();
    storage.setItem('stabileo-billing-intent', JSON.stringify({ tab: 'pay-now', at: Date.now() }));
    expect(billingStore.takeIntent(storage)).toBeNull();
  });

  it('show() remembers only for someone signed out', () => {
    const remember = vi.spyOn(billingStore, 'rememberIntent').mockImplementation(() => {});
    vi.spyOn(billingStore, 'load').mockResolvedValue();
    billingStore.show('plans');
    expect(remember).toHaveBeenCalledWith('plans');
    remember.mockClear();
    auth.isAuthenticated = true;
    billingStore.show('plans');
    expect(remember).not.toHaveBeenCalled();
    billingStore.close();
  });
});
