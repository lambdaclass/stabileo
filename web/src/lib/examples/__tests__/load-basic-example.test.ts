import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBasicExample } from '../basic-examples';
import { modelStore, tabManager } from '../../store';
import { flushDefinedLoadsSync } from '../../store/defined-loads';
import { fitRequest, frameWhenDue, FIT_AFTER_LOAD_MS } from '../../store/fit-request.svelte';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const load = async () => {
  tabManager.init();
  modelStore.clear();
  vi.useFakeTimers();
  expect(await loadBasicExample('3d-cantilever-load', true)).toBe(true);
  flushDefinedLoadsSync();
};

describe('loadBasicExample', () => {
  it('leaves no timer behind when nothing on screen frames it', async () => {
    vi.stubGlobal('window', undefined);
    await load();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
  });

  it('asks for a fit of the tab and load it made', async () => {
    await load();
    expect(fitRequest.pending).toEqual({ tab: tabManager.activeTabId, epoch: modelStore.loadEpoch });
    expect(fitRequest.isCurrent(fitRequest.pending!)).toBe(true);
  });
});

describe('frameWhenDue', () => {
  const framesAfter = async (between: () => void, ms = 1000) => {
    await load();
    const frame = vi.fn();
    const cancel = frameWhenDue(fitRequest.pending!, frame);
    between();
    await vi.advanceTimersByTimeAsync(ms);
    cancel();
    return frame.mock.calls.length;
  };

  it('frames the example it loaded once, 50 ms after the load', async () => {
    expect(FIT_AFTER_LOAD_MS).toBe(50);
    expect(await framesAfter(() => {}, FIT_AFTER_LOAD_MS - 1)).toBe(0);
    expect(await framesAfter(() => {}, FIT_AFTER_LOAD_MS)).toBe(1);
    expect(await framesAfter(() => {})).toBe(1);
  });

  it('frames nothing once another model replaces the example in the same tab', async () => {
    expect(await framesAfter(() => modelStore.restore({ ...modelStore.snapshot(), nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }]] }))).toBe(0);
  });

  it('frames nothing once another tab is taken', async () => {
    expect(await framesAfter(() => tabManager.createTab())).toBe(0);
  });

  it('frames nothing and holds no timer once cancelled', async () => {
    await load();
    const frame = vi.fn();
    frameWhenDue(fitRequest.pending!, frame)();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(frame).not.toHaveBeenCalled();
  });

  const mountApp = (frame: () => void) => {
    const r = fitRequest.pending;
    return r ? frameWhenDue(r, frame) : () => {};
  };

  it.fails('frames once across a remount after the fit fired', async () => {
    await load();
    const frame = vi.fn();
    const unmount = mountApp(frame);
    await vi.advanceTimersByTimeAsync(1000);
    unmount();
    expect(fitRequest.pending).toBeNull();
    mountApp(frame);
    await vi.advanceTimersByTimeAsync(1000);
    expect(frame).toHaveBeenCalledTimes(1);
  });

  it.fails('frames nothing on remount after the fit was cancelled', async () => {
    await load();
    const frame = vi.fn();
    mountApp(frame)();
    expect(fitRequest.pending).toBeNull();
    const unmount = mountApp(frame);
    await vi.advanceTimersByTimeAsync(1000);
    unmount();
    expect(frame).not.toHaveBeenCalled();
  });

  it('keeps a newer request when an older one is cancelled or fires', async () => {
    await load();
    const older = fitRequest.pending!;
    const cancelOlder = frameWhenDue(older, () => {});
    fitRequest.afterLoad();
    const newer = fitRequest.pending!;
    expect(newer).not.toBe(older);
    cancelOlder();
    expect(fitRequest.pending).toBe(newer);
    frameWhenDue(older, () => {});
    await vi.advanceTimersByTimeAsync(1000);
    expect(fitRequest.pending).toBe(newer);
  });
});
