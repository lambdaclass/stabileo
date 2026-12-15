/**
 * Bridge mode belongs to the tab it is used in: a new tab starts a fresh bridge, an edit in one
 * tab leaves the others as they were, and coming back to a tab finds its own draft and step.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { modelStore, tabManager, uiStore } from '..';
import { bridgeUi } from '../bridge.svelte';
import { bridgeData } from '../../bridge/apply';
import { defaultBridgeSpec } from '../../bridge/spec';

afterEach(() => { modelStore.clear(); bridgeUi.restore(undefined); });

describe('bridge mode across tabs', () => {
  it('starts fresh in a new tab, keeps each tab its own draft, and comes back to each', () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear();
    tabManager.init();
    const first = tabManager.activeTabId!;
    bridgeUi.restore(undefined);
    bridgeUi.edit((s) => { s.spans = [25, 35]; s.deck.width = 10.5; });
    bridgeUi.step = 'deck';
    expect(bridgeUi.apply()).not.toBeNull();
    bridgeUi.edit((s) => { s.deck.girderCount = 4; });

    tabManager.createTab();
    const second = tabManager.activeTabId!;
    expect(bridgeUi.draft).toEqual(defaultBridgeSpec());
    expect(bridgeUi.step).toBe('axis');
    expect(bridgeData()).toBeNull();
    bridgeUi.edit((s) => { s.spans = [40]; });

    tabManager.switchTab(first);
    expect(bridgeUi.draft.spans).toEqual([25, 35]);
    expect(bridgeUi.draft.deck.width).toBe(10.5);
    expect(bridgeUi.draft.deck.girderCount).toBe(4);
    expect(bridgeUi.step).toBe('deck');
    expect(bridgeUi.dirty).toBe(true);
    expect(bridgeData()!.spec.deck.girderCount).toBe(5);

    tabManager.switchTab(second);
    expect(bridgeUi.draft.spans).toEqual([40]);
    expect(bridgeData()).toBeNull();
  });

  it('starts over when another project is opened in the tab', () => {
    bridgeUi.edit((s) => { s.spans = [50]; });
    modelStore.announceNewProject();
    expect(bridgeUi.draft).toEqual(defaultBridgeSpec());
  });
});
