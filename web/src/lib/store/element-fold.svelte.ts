/**
 * Which element of a list in the Building panel is open, and which are picked in the view: the one
 * element picked opens by itself, so a click on the model shows its properties in its step's list.
 */
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { selectedPhysical } from '../model/building/edit-physical';

export function elementFold(ids: () => readonly number[]) {
  let openId = $state<number | null>(null);
  const picked = $derived.by(() => {
    void modelStore.model.groups; void uiStore.selectedElements; void uiStore.selectedShells; void uiStore.selectedPlates;
    return new Set(selectedPhysical().map((g) => g.id));
  });
  $effect(() => {
    if (picked.size !== 1) return;
    const [id] = picked;
    if (id !== undefined && ids().includes(id)) openId = id;
  });
  return {
    get open() { return openId; },
    isPicked: (id: number) => picked.has(id),
    toggle(id: number, open: boolean) { openId = open ? id : openId === id ? null : openId; },
    /** An edit placed the element again under a new id: keep it open. */
    moved(from: number, to: number | null) { if (to !== null && openId === from) openId = to; },
  };
}
