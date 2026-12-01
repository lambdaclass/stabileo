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
});
