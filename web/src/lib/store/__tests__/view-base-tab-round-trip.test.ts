import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { tabManager } from '../tabs.svelte';
import { sliceAt } from '../switch-2d';
import { beginView, markViewLanded, viewBase, viewEdited } from '../view-base.svelte';
import { enterSpace } from '../workspace-switch';

describe('a view kept in a tab', () => {
  beforeEach(() => {
    tabManager.init();
    uiStore.analysisMode = '3d';
    modelStore.clear();
  });

  it('is still unedited after visiting another tab, so leaving it opens no copy', () => {
    modelStore.addNode(0, 0, 0);
    modelStore.addNode(0, 0, 3);
    modelStore.addNode(0, 5, 0);
    modelStore.addNode(0, 5, 3);
    modelStore.addElement(1, 2, 'frame');
    modelStore.addElement(3, 4, 'frame');
    modelStore.addElement(2, 4, 'frame');
    modelStore.addSupport(1, 'fixed');
    modelStore.addSupport(3, 'fixed');
    const viewTab = tabManager.activeTabId!;
    beginView();
    expect(sliceAt('xz', 0).ok).toBe(true);
    markViewLanded();

    tabManager.createTab();
    tabManager.switchTab(viewTab);
    expect(viewBase.current).not.toBeNull();
    expect(viewEdited()).toBe(false);

    const tabs = tabManager.tabs.length;
    enterSpace();
    expect(tabManager.tabs.length).toBe(tabs);
    expect(modelStore.elements.size).toBe(3);
  });
});
