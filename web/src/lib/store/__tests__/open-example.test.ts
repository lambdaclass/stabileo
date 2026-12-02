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
import { loadBasicExample } from '../../examples/basic-examples';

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

  it('an example that fails after the user took another tab leaves them there, gives the tab it staged its mode back, and hides the panel again', async () => {
    const origin = tabManager.activeTabId!;
    tabManager.createTab();
    const other = tabManager.activeTabId!;
    uiStore.analysisMode = '2d';
    tabManager.switchTab(origin);
    let fail!: () => void;
    const opening = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    tabManager.switchTab(other);
    fail();
    expect(await opening).toBe(false);
    expect(tabManager.activeTabId, 'not pulled back').toBe(other);
    expect(uiStore.analysisMode, 'the tab taken keeps its own mode').toBe('2d');
    const originTab = tabManager.tabs.find((tab) => tab.id === origin);
    expect(originTab).toBeDefined();
    expect(originTab?.analysisMode).toBe('3d');
    expect(uiStore.proPanelVisible, 'the shared panel goes back as the open found it').toBe(false);
  });

  it('two opens on a tab that both fail give the tab back as the first found it', async () => {
    const fails: Array<() => void> = [];
    const pending = () => new Promise<boolean>((r) => { fails.push(() => r(false)); });
    const first = openExampleIn('pro', pending);
    await vi.waitFor(() => expect(fails).toHaveLength(1));
    const second = openExampleIn('pro', pending);
    await vi.waitFor(() => expect(fails).toHaveLength(2));
    fails[0]!();
    expect(await first).toBe(false);
    expect(uiStore.analysisMode, 'the second is still being read').toBe('pro');
    fails[1]!();
    expect(await second).toBe(false);
    expect(uiStore.analysisMode).toBe('3d');
    expect(uiStore.proPanelVisible).toBe(false);
  });

  it('a failed open puts the panel back once the user is on the tab it came from', async () => {
    modeLock.locked = true;
    const origin = tabManager.activeTabId!;
    let fail!: () => void;
    const opening = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    fail();
    expect(await opening).toBe(false);
    expect(tabManager.activeTabId).toBe(origin);
    expect(uiStore.proPanelVisible).toBe(false);
    modeLock.locked = false;
  });

  it('a failed open in a new tab leaves the panel to a newer open that staged it on the tab it came from', async () => {
    modeLock.locked = true;
    const origin = tabManager.activeTabId!;
    let fail!: () => void;
    const first = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    expect(tabManager.activeTabId).not.toBe(origin);
    tabManager.switchTab(origin);
    modeLock.locked = false;
    uiStore.analysisMode = '3d';
    uiStore.proPanelVisible = false;
    let finish!: () => void;
    const second = openExampleIn('pro', () => new Promise<boolean>((r) => { finish = () => r(true); }));
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    expect(tabManager.activeTabId).toBe(origin);
    expect(uiStore.proPanelVisible).toBe(true);
    fail();
    expect(await first).toBe(false);
    expect(tabManager.activeTabId).toBe(origin);
    expect(uiStore.analysisMode).toBe('pro');
    expect(uiStore.proPanelVisible).toBe(true);
    finish();
    expect(await second).toBe(true);
    expect(uiStore.proPanelVisible).toBe(true);
  });

  for (const order of ['newer first', 'older first'] as const) {
    it(`an open that found the panel staged by another gives it back hidden once both fail, ${order}`, async () => {
      modeLock.locked = true;
      const origin = tabManager.activeTabId!;
      let failOlder!: () => void;
      const older = openExampleIn('pro', () => new Promise<boolean>((r) => { failOlder = () => r(false); }));
      await vi.waitFor(() => expect(failOlder).toBeTypeOf('function'));
      tabManager.switchTab(origin);
      modeLock.locked = false;
      uiStore.analysisMode = '3d';
      expect(uiStore.proPanelVisible, 'the older open left the panel staged').toBe(true);
      let failNewer!: () => void;
      const newer = openExampleIn('pro', () => new Promise<boolean>((r) => { failNewer = () => r(false); }));
      await vi.waitFor(() => expect(failNewer).toBeTypeOf('function'));
      const ends = order === 'newer first' ? [[failNewer, newer], [failOlder, older]] as const : [[failOlder, older], [failNewer, newer]] as const;
      ends[0][0]();
      expect(await ends[0][1]).toBe(false);
      expect(uiStore.proPanelVisible, 'the other is still being read').toBe(true);
      ends[1][0]();
      expect(await ends[1][1]).toBe(false);
      expect(tabManager.activeTabId).toBe(origin);
      expect(uiStore.analysisMode).toBe('3d');
      expect(uiStore.proPanelVisible).toBe(false);
    });
  }

  for (const order of ['the other tab loads first', 'this tab fails first'] as const) {
    it(`an open that fails on one tab leaves the panel an open on another tab showed and loaded, ${order}`, async () => {
      const a = tabManager.activeTabId!;
      tabManager.createTab();
      const b = tabManager.activeTabId!;
      uiStore.analysisMode = '3d';
      tabManager.switchTab(a);
      let failA!: () => void;
      const onA = openExampleIn('pro', () => new Promise<boolean>((r) => { failA = () => r(false); }));
      await vi.waitFor(() => expect(failA).toBeTypeOf('function'));
      tabManager.switchTab(b);
      expect(uiStore.analysisMode).toBe('3d');
      let finishB!: () => void;
      const onB = openExampleIn('pro', () => new Promise<boolean>((r) => { finishB = () => r(true); }));
      await vi.waitFor(() => expect(finishB).toBeTypeOf('function'));
      if (order === 'the other tab loads first') {
        finishB();
        expect(await onB).toBe(true);
        tabManager.switchTab(a);
        failA();
        expect(await onA).toBe(false);
      } else {
        tabManager.switchTab(a);
        failA();
        expect(await onA).toBe(false);
        expect(uiStore.proPanelVisible, 'the open on the other tab is still being read').toBe(true);
        finishB();
        expect(await onB).toBe(true);
      }
      expect(tabManager.activeTabId).toBe(a);
      expect(uiStore.analysisMode, 'the failed tab gets its mode back').toBe('3d');
      const tabB = tabManager.tabs.find((tab) => tab.id === b);
      expect(tabB).toBeDefined();
      expect(tabB?.analysisMode).toBe('pro');
      expect(uiStore.proPanelVisible).toBe(true);
    });
  }

  for (const failsFirst of ['A', 'B'] as const) {
    for (const activeAtEnd of ['A', 'B'] as const) {
      it(`opens on tabs A and B that both fail, ${failsFirst} first, hide the panel again with tab ${activeAtEnd} active`, async () => {
        const a = tabManager.activeTabId;
        expect(a).toBeTruthy();
        tabManager.createTab();
        const b = tabManager.activeTabId;
        expect(b).toBeTruthy();
        expect(b).not.toBe(a);
        const tabs = { A: a as string, B: b as string };
        uiStore.analysisMode = '3d';
        tabManager.switchTab(tabs.A);
        const fail: Partial<Record<'A' | 'B', () => void>> = {};
        const onA = openExampleIn('pro', () => new Promise<boolean>((r) => { fail.A = () => r(false); }));
        await vi.waitFor(() => expect(fail.A).toBeTypeOf('function'));
        tabManager.switchTab(tabs.B);
        const onB = openExampleIn('pro', () => new Promise<boolean>((r) => { fail.B = () => r(false); }));
        await vi.waitFor(() => expect(fail.B).toBeTypeOf('function'));
        const opens = { A: onA, B: onB };
        const failsLast = failsFirst === 'A' ? 'B' : 'A';
        tabManager.switchTab(tabs[activeAtEnd]);
        fail[failsFirst]?.();
        expect(await opens[failsFirst]).toBe(false);
        expect(uiStore.proPanelVisible, `the open on tab ${failsLast} is still being read`).toBe(true);
        fail[failsLast]?.();
        expect(await opens[failsLast]).toBe(false);
        expect(tabManager.activeTabId).toBe(tabs[activeAtEnd]);
        expect(uiStore.analysisMode).toBe('3d');
        expect(uiStore.proPanelVisible).toBe(false);
      });
    }
  }

  it('a held tab keeps its new tab once the project was renamed or its drawing plane changed', async () => {
    const origin = tabManager.activeTabId!;
    const tabs = tabManager.tabs.length;
    const failWhile = async (edit: () => void) => {
      tabManager.switchTab(origin);
      modeLock.locked = true;
      let fail!: () => void;
      const opening = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
      await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
      const opened = tabManager.activeTabId;
      edit();
      fail();
      expect(await opening).toBe(false);
      expect(tabManager.activeTabId).toBe(opened);
    };
    await failWhile(() => { modelStore.model.name = 'Puente'; });
    expect(tabManager.tabs.length).toBe(tabs + 1);
    await failWhile(() => { uiStore.analysisMode = '2d'; uiStore.drawPlane2D = 'yz'; });
    expect(tabManager.tabs.length).toBe(tabs + 2);
    modeLock.locked = false;
  });

  it('an open read out by a newer one leaves the newer one its mode and panel', async () => {
    let supersede!: () => void;
    const first = openExampleIn('pro', () => new Promise<boolean>((r) => { supersede = () => r(false); }));
    await vi.waitFor(() => expect(supersede).toBeTypeOf('function'));
    let finish!: () => void;
    const second = openExampleIn('pro', () => new Promise<boolean>((r) => { finish = () => r(true); }));
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    supersede();
    expect(await first).toBe(false);
    expect(uiStore.analysisMode).toBe('pro');
    expect(uiStore.proPanelVisible).toBe(true);
    finish();
    expect(await second).toBe(true);
    expect(uiStore.analysisMode).toBe('pro');
  });

  it('a held tab keeps its new tab once anything was set up in it, not only geometry', async () => {
    modeLock.locked = true;
    const origin = tabManager.activeTabId!;
    const tabs = tabManager.tabs.length;
    let fail!: () => void;
    const opening = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    const opened = tabManager.activeTabId;
    expect(opened).not.toBe(origin);
    modelStore.addLoadCase('Wind X', 'W');
    fail();
    expect(await opening).toBe(false);
    expect(tabManager.activeTabId).toBe(opened);
    expect(tabManager.tabs.length).toBe(tabs + 1);
    modeLock.locked = false;
  });

  it('a held tab: the new tab is dropped behind a user who left it, and kept with what they drew in it', async () => {
    modeLock.locked = true;
    const origin = tabManager.activeTabId!;
    tabManager.createTab();
    const other = tabManager.activeTabId!;
    tabManager.switchTab(origin);
    const tabs = tabManager.tabs.length;
    let fail!: () => void;
    let opening = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    tabManager.switchTab(other);
    fail();
    expect(await opening).toBe(false);
    expect(tabManager.activeTabId).toBe(other);
    expect(tabManager.tabs.length, 'the untouched new tab is gone').toBe(tabs);

    tabManager.switchTab(origin);
    fail = undefined as unknown as () => void;
    opening = openExampleIn('pro', () => new Promise<boolean>((r) => { fail = () => r(false); }));
    await vi.waitFor(() => expect(fail).toBeTypeOf('function'));
    const opened = tabManager.activeTabId;
    modelStore.addNode(1, 2, 3);
    fail();
    expect(await opening).toBe(false);
    expect(tabManager.activeTabId, 'the user stays with the node they drew').toBe(opened);
    expect(tabManager.tabs.length).toBe(tabs + 1);
    modeLock.locked = false;
  });

  it('writes nothing into a tab the user took while the example was being read', async () => {
    const origin = tabManager.activeTabId!;
    tabManager.createTab();
    const other = tabManager.activeTabId!;
    tabManager.switchTab(origin);
    const opening = openExampleIn('space', () => loadBasicExample('3d-cantilever-load', true));
    tabManager.switchTab(other);
    const result = await opening;
    expect(modelStore.nodes.size, 'the tab taken is still empty').toBe(0);
    expect(result).toBe(false);
    expect(tabManager.activeTabId).toBe(other);
    tabManager.switchTab(origin);
    expect(modelStore.nodes.size, 'nor did it reach the tab it was opened from').toBe(0);
  });

  it('opens a Basic example when nothing interrupts it', async () => {
    expect(await openExampleIn('space', () => loadBasicExample('3d-cantilever-load', true))).toBe(true);
    expect(modelStore.nodes.size).toBeGreaterThan(0);
  });
});
