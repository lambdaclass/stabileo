import { uiStore } from './ui.svelte';
import { tabManager } from './tabs.svelte';
import { modelStore } from './model.svelte';
import { modeLock } from './mode-lock.svelte';
import { examplesUi, type ExampleShelf } from './examples-ui.svelte';
import { currentWorkspace } from './workspace-switch';
import { runEngineActionAsync } from './engine-action';
import { initSolver } from '../engine/wasm-solver';
import { EngineUnavailableError } from '../engine/engine-unavailable';
import { clearPhoneSheet } from '../examples/basic-examples';
import { modelFingerprint } from './view-base.svelte';

const opensElsewhere = (target: ExampleShelf) => target !== currentWorkspace() && modeLock.locked;

async function engineReady(): Promise<boolean> {
  return (await runEngineActionAsync(async () => {
    try { await initSolver(); } catch { throw new EngineUnavailableError("the example's combinations"); }
    return true;
  })) === true;
}

/**
 * An example from another mode turns the tab to that mode, or opens a tab of its own when this one
 * is held in its mode. A PRO example needs the engine: without it nothing is opened or switched,
 * and an example that does not load leaves the tab and the mode as they were.
 */
let generation = 0;

export async function openExampleIn(target: ExampleShelf, load: () => Promise<boolean>): Promise<boolean> {
  const origin = tabManager.activeTabId;
  if (target === 'pro' && !(await engineReady())) return false;
  if (tabManager.activeTabId !== origin) return false;
  examplesUi.close();
  clearPhoneSheet();
  const was = { analysisMode: uiStore.analysisMode, proPanelVisible: uiStore.proPanelVisible };
  const created = opensElsewhere(target);
  if (created) tabManager.createTab();
  const opened = tabManager.activeTabId;
  const initial = modelFingerprint(modelStore.snapshot());
  const staged = target === 'pro' && uiStore.appMode !== 'pro';
  if (staged) {
    uiStore.analysisMode = 'pro';
    uiStore.proPanelVisible = true;
  }
  const mine = ++generation;
  let loaded = false;
  try {
    loaded = await load();
  } finally {
    if (!loaded && opened && mine === generation) undo({ origin, opened, created, staged, initial, was });
  }
  return loaded;
}

interface Staged {
  origin: string | null;
  opened: string;
  created: boolean;
  staged: boolean;
  initial: string;
  was: { analysisMode: typeof uiStore.analysisMode; proPanelVisible: boolean };
}

function untouched(id: string, initial: string): boolean {
  const s = id === tabManager.activeTabId ? modelStore.snapshot() : tabManager.tabs.find((tab) => tab.id === id)?.modelSnapshot;
  return !!s && modelFingerprint(s) === initial;
}

function undo({ origin, opened, created, staged, initial, was }: Staged): void {
  const here = tabManager.activeTabId === opened;
  if (created) {
    if (!untouched(opened, initial)) return;
    if (here && origin) tabManager.switchTab(origin);
    tabManager.discardTab(opened);
    if (staged) uiStore.proPanelVisible = was.proPanelVisible;
    return;
  }
  if (!staged) return;
  uiStore.proPanelVisible = was.proPanelVisible;
  if (here) uiStore.analysisMode = was.analysisMode;
  else tabManager.setStoredMode(opened, was.analysisMode);
}

export function holdsAnotherMode(target: ExampleShelf): boolean {
  return opensElsewhere(target);
}
