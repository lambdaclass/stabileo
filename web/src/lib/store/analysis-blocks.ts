/**
 * What stops an analysis before it starts, said in one message: a floor load whose zone the slab
 * cannot take (`defined-loads.ts`), or a slab whose type is still pending, which is drawn and seen
 * but has no stiffness or weight to give until it is defined.
 */
import { modelStore } from './model.svelte';
import { tp } from '../i18n';
import { floorLoadBlockMessage } from './defined-loads';
import { PHYSICAL_GROUP_KIND } from '../model/physical/types';

export function pendingSlabs(): string[] {
  return [...modelStore.model.groups.values()]
    .filter((g) => g.kind === PHYSICAL_GROUP_KIND && (g.data as { kind?: string; typology?: string } | undefined)?.kind === 'slab' && (g.data as { typology?: string }).typology === 'pending')
    .map((g) => g.name);
}

export function analysisBlockMessage(): string | null {
  const floor = floorLoadBlockMessage();
  if (floor) return floor;
  const pending = pendingSlabs();
  return pending.length ? tp('building.slabs.pendingBlocks', { names: pending.join(', ') }) : null;
}
