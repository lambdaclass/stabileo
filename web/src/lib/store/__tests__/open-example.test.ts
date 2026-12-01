import { describe, it, expect, vi, beforeEach } from 'vitest';

const gate = vi.hoisted(() => ({ wait: null as Promise<void> | null }));

vi.mock('../../engine/wasm-solver', async (orig) => {
  const actual = await orig<typeof import('../../engine/wasm-solver')>();
  return { ...actual, initSolver: async () => { if (gate.wait) await gate.wait; } };
});

import { uiStore } from '../ui.svelte';
import { modelStore } from '../model.svelte';
import { tabManager } from '../tabs.svelte';
import { modeLock } from '../mode-lock.svelte';
import { openExampleIn } from '../open-example';

describe('opening an example from another mode', () => {
  beforeEach(() => {
    gate.wait = null;
    tabManager.init();
    modelStore.clear();
    uiStore.analysisMode = '3d';
    uiStore.proPanelVisible = false;
    modeLock.locked = false;
  });

  it('an example that does not load leaves the mode as it was', async () => {
    expect(await openExampleIn('pro', async () => false)).toBe(false);
    expect(uiStore.analysisMode).toBe('3d');
    expect(uiStore.proPanelVisible).toBe(false);
    await expect(openExampleIn('pro', async () => { throw new Error('broken example'); })).rejects.toThrow('broken example');
    expect(uiStore.analysisMode).toBe('3d');
  });

  it('a held tab gets no new tab from an example that does not load', async () => {
    modeLock.locked = true;
    const tabs = tabManager.tabs.length, origin = tabManager.activeTabId;
    let during: string | null = null;
    expect(await openExampleIn('pro', async () => { during = tabManager.activeTabId; return false; })).toBe(false);
    expect(during).not.toBe(origin);
    expect(tabManager.tabs.length).toBe(tabs);
    expect(tabManager.activeTabId).toBe(origin);
    expect(uiStore.analysisMode).toBe('3d');
    modeLock.locked = false;
  });

  it('a held tab keeps the new tab of an example that loads', async () => {
    modeLock.locked = true;
    const tabs = tabManager.tabs.length, origin = tabManager.activeTabId;
    expect(await openExampleIn('pro', async () => true)).toBe(true);
    expect(tabManager.tabs.length).toBe(tabs + 1);
    expect(tabManager.activeTabId).not.toBe(origin);
    expect(uiStore.analysisMode).toBe('pro');
    modeLock.locked = false;
  });

  it('is dropped when another tab was taken while the engine started', async () => {
    const origin = tabManager.activeTabId!;
    tabManager.createTab();
    const other = tabManager.activeTabId!;
    tabManager.switchTab(origin);
    let release!: () => void;
    gate.wait = new Promise((r) => { release = r; });
    const load = vi.fn(async () => true);
    const opening = openExampleIn('pro', load);
    tabManager.switchTab(other);
    release();
    expect(await opening).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(tabManager.activeTabId).toBe(other);
    expect(uiStore.analysisMode).toBe('3d');
  });
});
