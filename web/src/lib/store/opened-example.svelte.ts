import { modelStore } from './model.svelte';

let opened = $state<{ id: string; epoch: number } | null>(null);

/** The gallery example the open model is, until another model takes its place. */
export const openedExample = {
  get id(): string | null { return opened && opened.epoch === modelStore.loadEpoch ? opened.id : null; },
  set(id: string | null): void { opened = id ? { id, epoch: modelStore.loadEpoch } : null; },
};
