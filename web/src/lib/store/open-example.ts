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
 * is held in its mode. A PRO example needs the engine: without it nothing is opened or switched.
 */
export async function openExampleIn(target: ExampleShelf, load: () => Promise<boolean>): Promise<boolean> {
  examplesUi.close();
  if (target === 'pro' && !(await engineReady())) return false;
  clearPhoneSheet();
  if (opensElsewhere(target)) tabManager.createTab();
  if (target === 'pro' && uiStore.appMode !== 'pro') {
    uiStore.analysisMode = 'pro';
    uiStore.proPanelVisible = true;
  }
  return load();
}

export function holdsAnotherMode(target: ExampleShelf): boolean {
  return opensElsewhere(target);
}
