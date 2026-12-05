import { modelStore } from './model.svelte';
import { tabManager } from './tabs.svelte';

export interface FitRequest { readonly tab: string | null; readonly epoch: number }

export const FIT_AFTER_LOAD_MS = 50;

let pending = $state.raw<FitRequest | null>(null);

export const fitRequest = {
  get pending(): FitRequest | null { return pending; },
  afterLoad(): void {
    pending = { tab: tabManager.activeTabId, epoch: modelStore.loadEpoch };
  },
  isCurrent(r: FitRequest): boolean {
    return tabManager.activeTabId === r.tab && modelStore.loadEpoch === r.epoch;
  },
  retire(r: FitRequest): boolean {
    if (pending !== r) return false;
    pending = null;
    return true;
  },
};

export function frameWhenDue(r: FitRequest, frame: () => void): () => void {
  const timer = setTimeout(() => {
    if (fitRequest.retire(r) && fitRequest.isCurrent(r)) frame();
  }, FIT_AFTER_LOAD_MS);
  return () => {
    clearTimeout(timer);
    fitRequest.retire(r);
  };
}
