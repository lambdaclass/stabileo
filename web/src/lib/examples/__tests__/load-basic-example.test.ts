import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBasicExample } from '../basic-examples';
import { modelStore, tabManager } from '../../store';
import { flushDefinedLoadsSync } from '../../store/defined-loads';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('loadBasicExample', () => {
  it.fails('leaves no timer behind when nothing on screen frames it', async () => {
    tabManager.init();
    modelStore.clear();
    vi.stubGlobal('window', undefined);
    vi.useFakeTimers();
    expect(await loadBasicExample('3d-cantilever-load', true)).toBe(true);
    flushDefinedLoadsSync();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
  });

  const fitsAfter = async (between: () => void) => {
    tabManager.init();
    modelStore.clear();
    const fits = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: (e: Event) => fits(e.type) });
    vi.useFakeTimers();
    expect(await loadBasicExample('3d-cantilever-load', true)).toBe(true);
    between();
    await vi.advanceTimersByTimeAsync(1000);
    return fits.mock.calls.filter(([type]) => type === 'stabileo-zoom-to-fit').length;
  };

  it('frames the example it loaded', async () => {
    expect(await fitsAfter(() => {})).toBe(1);
  });

  it('frames nothing once another model replaces the example in the same tab', async () => {
    expect(await fitsAfter(() => modelStore.restore({ ...modelStore.snapshot(), nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }]] }))).toBe(0);
  });
});
