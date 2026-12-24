import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../engine/wasm-solver', async (orig) => ({ ...(await orig<typeof import('../../engine/wasm-solver')>()), initSolver: async () => {} }));
const pro = vi.hoisted(() => ({ opened: [] as string[] }));
vi.mock('../../pro/load-pro-example', () => ({
  loadProExample: async (ex: { id: string }) => {
    pro.opened.push(ex.id);
    const { modelStore } = await import('../model.svelte');
    modelStore.clear();
    modelStore.addNode(1, 2, 3);
    return true;
  },
}));

import { modeLock } from '../mode-lock.svelte';
import { modelStore } from '../model.svelte';
import { exampleLinkSolves, openExampleLink } from '../open-example-link';
import { tabManager } from '../tabs.svelte';
import { uiStore } from '../ui.svelte';
import '../../pro/example-catalog';
import '../../templates/validation';

const work = () => { modelStore.addNode(0, 0); modelStore.addNode(7, 0); };

describe('a ?example= link', () => {
  beforeEach(() => {
    pro.opened.length = 0;
    modeLock.locked = false;
    uiStore.embedMode = false;
    uiStore.analysisMode = '2d';
    modelStore.clear();
    tabManager.init();
    for (const tab of tabManager.tabs.filter((x) => x.id !== tabManager.activeTabId)) tabManager.discardTab(tab.id);
  });

  it('to PRO opens the catalogue example in PRO when the restored tab was an empty Basic one', async () => {
    const tabs = tabManager.tabs.length;
    expect(await openExampleLink('pro-car-park', 'pro')).toBe(true);
    expect(pro.opened).toEqual(['pro-car-park']);
    expect(uiStore.analysisMode).toBe('pro');
    expect(modelStore.nodes.size).toBe(1);
    expect(tabManager.tabs.length).toBe(tabs);
  });

  it.each([['pro-car-park', 'pro', 'pro'], ['cantilever', 'basico', '2d'], ['grid-beams', 'basico', '3d'], ['3d-nave-industrial', 'basico', '3d']] as const)(
    'to %s leaves the work on a restored PRO tab untouched and opens beside it in its own mode', async (id, mode, analysis) => {
      uiStore.analysisMode = 'pro';
      work();
      const origin = tabManager.activeTabId!;
      const tabs = tabManager.tabs.length;
      expect(await openExampleLink(id, mode)).toBe(true);
      expect(uiStore.analysisMode).toBe(analysis);
      expect(tabManager.tabs.length).toBe(tabs + 1);
      tabManager.switchTab(origin);
      expect(uiStore.analysisMode).toBe('pro');
      expect([...modelStore.nodes.values()].map((n) => n.x)).toEqual([0, 7]);
    });

  it('that names no example opens no tab and changes no mode', async () => {
    work();
    const tabs = tabManager.tabs.length;
    expect(await openExampleLink('nope', 'pro')).toBe(false);
    expect(await openExampleLink('pro-car-park', 'basico')).toBe(false);
    expect(tabManager.tabs.length).toBe(tabs);
    expect(uiStore.analysisMode).toBe('2d');
    expect(modelStore.nodes.size).toBe(2);
  });

  it('inside an embed replaces the model in place', async () => {
    uiStore.embedMode = true;
    work();
    const tabs = tabManager.tabs.length;
    expect(await openExampleLink('cantilever', 'basico')).toBe(true);
    expect(tabManager.tabs.length).toBe(tabs);
  });
});

describe('exampleLinkSolves', () => {
  it('leaves an example opened in the editor unsolved, and solves where results are shown on arrival', () => {
    const solves = (q: string, embedded = false) => exampleLinkSolves(new URLSearchParams(q), { embedded });
    expect(solves('example=pro-car-park')).toBe(false);
    expect(solves('example=portal-frame&tab=portal')).toBe(false);
    expect(solves('example=torsion-tube&inspect=1')).toBe(true);
    expect(solves('embed&example=deep-beam-bar', true)).toBe(true);
  });
});
