import { uiStore } from './ui.svelte';
import { tabManager } from './tabs.svelte';
import { modeLock } from './mode-lock.svelte';
import { examplesUi, type ExampleShelf } from './examples-ui.svelte';
import { currentWorkspace } from './workspace-switch';
import { runEngineActionAsync } from './engine-action';
import { initSolver } from '../engine/wasm-solver';
import { EngineUnavailableError } from '../engine/engine-unavailable';
import { clearPhoneSheet } from '../examples/basic-examples';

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
  if (target === 'pro' && uiStore.appMode !== 'pro') {
    uiStore.analysisMode = 'pro';
    uiStore.proPanelVisible = true;
  }
  let loaded = false;
  try {
    loaded = await load();
  } finally {
    if (!loaded) undo(created ? opened : null, origin, was);
  }
  return loaded;
}

function undo(opened: string | null, origin: string | null, was: { analysisMode: typeof uiStore.analysisMode; proPanelVisible: boolean }): void {
  if (opened && origin && opened !== origin) {
    tabManager.switchTab(origin);
    tabManager.discardTab(opened);
    return;
  }
  uiStore.analysisMode = was.analysisMode;
  uiStore.proPanelVisible = was.proPanelVisible;
}

export function holdsAnotherMode(target: ExampleShelf): boolean {
  return opensElsewhere(target);
}
