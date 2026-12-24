import { modelStore } from '../store/model.svelte';
import { bridgeUi } from '../store/bridge.svelte';
import type { BridgeSpec } from '../bridge/spec';

/** The AI's bridge as the model, in one undo step, and as Bridge mode's draft so the person goes on from it there. */
export function placeBridge(spec: BridgeSpec): void {
  modelStore.batch(() => {
    modelStore.clear();
    bridgeUi.draft = structuredClone(spec);
    if (!bridgeUi.apply()) throw new Error('bridge spec has issues');
  });
}
