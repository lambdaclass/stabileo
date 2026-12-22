import { beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { modelStore } from '../model.svelte';
import { tabManager } from '../tabs.svelte';
import { uiStore } from '../ui.svelte';
import { openExampleIn } from '../open-example';
import { openBasicCopy } from '../workspace-switch';

describe('a tab held while its model is rewritten', () => {
  beforeEach(() => { tabManager.init(); modelStore.clear(); uiStore.analysisMode = 'pro'; modelStore.addNode(1, 2, 3); });

  it('is not left nor loaded over, each refusal said, and everything works once released', async () => {
    const tabs = tabManager.tabCount, home = tabManager.activeTabId;
    const release = tabManager.holdActiveTab();
    let loaded = false;
    const load = async () => { loaded = true; modelStore.clear(); return true; };
    const said = () => uiStore.toasts.length;
    let before = said();
    expect(tabManager.createTab()).toBe(false);
    expect(said()).toBeGreaterThan(before);
    before = said();
    expect(await openExampleIn('pro', load)).toBe(false);
    expect(openBasicCopy('copy')).toBe(false);
    expect([loaded, tabManager.tabCount, tabManager.activeTabId, modelStore.nodes.size, uiStore.analysisMode]).toEqual([false, tabs, home, 1, 'pro']);
    release();
    expect(tabManager.createTab()).toBe(true);
    expect(tabManager.tabCount).toBe(tabs + 1);
  });
});
