import type { ProExample } from '../data/pro-examples';
import { runEngineActionAsync } from '../store/engine-action';
import { resetProjectProvenance } from '../store/project-provenance';
import { uiStore, resultsStore, tabManager, modelStore } from '../store';

let fitTimers: ReturnType<typeof setTimeout>[] = [];

export async function loadProExample(ex: ProExample): Promise<boolean> {
  if ((await runEngineActionAsync(async () => { await ex.load(); return true; })) !== true) return false;
  resetProjectProvenance();
  uiStore.showLengths3D = false;
  uiStore.hideNodeIds();
  uiStore.showElementLabels3D = false;
  tabManager.syncActiveTabName();
  resultsStore.clear();
  resultsStore.clear3D();
  for (const timer of fitTimers) clearTimeout(timer);
  const tab = tabManager.activeTabId, epoch = modelStore.loadEpoch;
  const fit = () => {
    if (tabManager.activeTabId === tab && modelStore.loadEpoch === epoch) window.dispatchEvent(new Event('stabileo-zoom-to-fit'));
  };
  fitTimers = [200, 600].map((ms) => setTimeout(fit, ms));
  return true;
}
