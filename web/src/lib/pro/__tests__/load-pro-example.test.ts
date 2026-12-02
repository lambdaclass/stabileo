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
    const ex = { load: async () => true } as unknown as ProExample;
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
    const ex = { load: async () => true } as unknown as ProExample;
    expect(await loadProExample(ex)).toBe(true);
    tabManager.switchTab(other);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fits.mock.calls.filter(([type]) => type === 'stabileo-zoom-to-fit')).toEqual([]);
  });

  it('frames nothing once another model replaces the example in the same tab', async () => {
    vi.useFakeTimers();
    const fits = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => fits(e.type) });
    const { tabManager, modelStore } = await import('../../store');
    const { loadProExample } = await import('../load-pro-example');
    tabManager.init();
    const tab = tabManager.activeTabId;
    const ex = { load: async () => true } as unknown as ProExample;
    expect(await loadProExample(ex)).toBe(true);
    modelStore.restore({ ...modelStore.snapshot(), nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }]] });
    await vi.advanceTimersByTimeAsync(1000);
    expect(tabManager.activeTabId).toBe(tab);
    expect(fits.mock.calls.filter(([type]) => type === 'stabileo-zoom-to-fit')).toEqual([]);
  });

  it('reports an example that did not load', async () => {
    const { loadProExample } = await import('../load-pro-example');
    expect(await loadProExample({ load: async () => false } as unknown as ProExample)).toBe(false);
  });
});
