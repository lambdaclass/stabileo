import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ProExample } from '../../data/pro-examples';

vi.mock('../../store/engine-action', () => ({ runEngineActionAsync: async (f: () => Promise<unknown>) => f() }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadProExample', () => {
  it('drops the framing still pending from an example replaced before it fired', async () => {
    vi.useFakeTimers();
    const fits = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => fits(e.type) });
    const { loadProExample } = await import('../load-pro-example');
    const ex = { load: async () => {} } as unknown as ProExample;
    expect(await loadProExample(ex)).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    expect(await loadProExample(ex)).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fits.mock.calls).toEqual([['stabileo-zoom-to-fit'], ['stabileo-zoom-to-fit']]);
  });

  it('frames only the tab and the model it loaded, not a tab taken before the framing fires', async () => {
    vi.useFakeTimers();
    const fits = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => fits(e.type) });
    const { tabManager } = await import('../../store');
    const { loadProExample } = await import('../load-pro-example');
    tabManager.init();
    const origin = tabManager.activeTabId!;
    tabManager.createTab();
    const other = tabManager.activeTabId!;
    tabManager.switchTab(origin);
    const ex = { load: async () => {} } as unknown as ProExample;
    expect(await loadProExample(ex)).toBe(true);
    tabManager.switchTab(other);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fits.mock.calls.filter(([type]) => type === 'stabileo-zoom-to-fit')).toEqual([]);
  });
});
