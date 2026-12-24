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
import { snapshotHoldsWork } from './file';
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
 * and when every open in flight on a tab fails, the tab and the mode go back to how the first of
 * them found it. The panel is shared by every tab: once no open that staged it is in flight and
 * none of them loaded, it goes back to how the first of them found it, whichever tab is active.
 */
export async function openExampleIn(target: ExampleShelf, load: () => Promise<boolean>, { keepWork = false } = {}): Promise<boolean> {
  const origin = tabManager.activeTabId;
  if (target === 'pro' && !(await engineReady())) return false;
  if (tabManager.activeTabId !== origin) return false;
  examplesUi.close();
  clearPhoneSheet();
  const was = { analysisMode: uiStore.analysisMode, proPanelVisible: uiStore.proPanelVisible };
  const created = opensElsewhere(target) || (keepWork && snapshotHoldsWork(modelStore.snapshot()));
  if (created) tabManager.createTab();
  const opened = tabManager.activeTabId;
  if (!opened) return load();
  const staged = target === 'pro' && uiStore.appMode !== 'pro';
  if (staged) {
    uiStore.analysisMode = 'pro';
    uiStore.proPanelVisible = true;
  }
  const open: InFlight = inFlight.get(opened) ?? { origin, created, staged: false, was: was.analysisMode, initial: stagedFingerprint(opened), pending: 0, loaded: false, panel: null };
  open.staged ||= staged;
  if (staged && !open.panel) {
    panelHold ??= { was: was.proPanelVisible, opens: new Set(), loaded: false };
    open.panel = panelHold;
    panelHold.opens.add(open);
  }
  open.pending++;
  inFlight.set(opened, open);
  let loaded = false;
  try {
    loaded = await load();
  } finally {
    open.loaded ||= loaded;
    if (--open.pending === 0) {
      inFlight.delete(opened);
      if (!open.loaded) undo(opened, open);
      release(open);
    }
  }
  return loaded;
}

interface InFlight {
  origin: string | null;
  created: boolean;
  staged: boolean;
  was: typeof uiStore.analysisMode;
  initial: string;
  pending: number;
  loaded: boolean;
  panel: PanelHold | null;
}

interface PanelHold {
  was: boolean;
  opens: Set<InFlight>;
  loaded: boolean;
}

const inFlight = new Map<string, InFlight>();
let panelHold: PanelHold | null = null;

function release(open: InFlight): void {
  const hold = open.panel;
  if (!hold) return;
  hold.opens.delete(open);
  hold.loaded ||= open.loaded;
  if (hold.opens.size > 0) return;
  if (panelHold === hold) panelHold = null;
  if (!hold.loaded) uiStore.proPanelVisible = hold.was;
}

function stagedFingerprint(id: string): string {
  const tab = tabManager.tabs.find((x) => x.id === id);
  const s = id === tabManager.activeTabId ? modelStore.snapshot() : tab?.modelSnapshot;
  return s ? JSON.stringify([modelFingerprint(s), s.name ?? null, s.drawPlane2D ?? null, tab?.name ?? null]) : '';
}

function undo(opened: string, open: InFlight): void {
  const { origin, created, staged, was, initial } = open;
  const here = tabManager.activeTabId === opened;
  if (created) {
    if (stagedFingerprint(opened) !== initial) return;
    if (here && origin) tabManager.switchTab(origin);
    tabManager.discardTab(opened);
  } else if (staged) {
    if (here) uiStore.analysisMode = was;
    else tabManager.setStoredMode(opened, was);
  }
}

export function holdsAnotherMode(target: ExampleShelf): boolean {
  return opensElsewhere(target);
}
