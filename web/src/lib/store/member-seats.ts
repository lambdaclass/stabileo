import { modelStore } from './model.svelte';
import { seatOffsets } from '../model/member-seat';
import type { MemberOffset } from '../model/element-3d-metadata';

export const nearOffsets = (a: MemberOffset | null | undefined, b: MemberOffset | null | undefined): boolean => {
  const at = (o: MemberOffset | null | undefined, end: 'i' | 'j') => o?.[end] ?? { x: 0, y: 0, z: 0 };
  return (a?.frame ?? 'global') === (b?.frame ?? 'global') && (['i', 'j'] as const).every((end) =>
    (['x', 'y', 'z'] as const).every((k) => Math.abs(at(a, end)[k] - at(b, end)[k]) < 1e-9));
};

/**
 * The offsets of the members that rest on others, written again from the sections that touch:
 * after an edit, and before an analysis reads the model. Derived data, so it takes no undo step
 * of its own (`defined-loads.ts`). Returns how many members moved.
 */
export function syncMemberSeats(): number {
  const { elements } = modelStore;
  let any = false;
  for (const e of elements.values()) if (e.seat) { any = true; break; }
  if (!any) return 0;
  const moved = [...seatOffsets(modelStore.model)].filter(([id, o]) => !nearOffsets(elements.get(id)?.offset, o));
  if (!moved.length) return 0;
  modelStore.amendLastStep(() => modelStore.bulkMutate(() => {
    for (const [id, o] of moved) modelStore.updateElement(id, { offset: o ?? undefined });
  }));
  return moved.length;
}

/** Rest members on the ones they cross, on the side `toward` points to, or put them back on their nodes (null); one undo step. */
export function seatMembers(ids: Iterable<number>, toward: readonly [number, number, number] | null): void {
  modelStore.batch(() => {
    modelStore.bulkMutate(() => {
      for (const id of ids) {
        if (modelStore.elements.get(id)?.type !== 'frame') continue;
        modelStore.updateElement(id, toward ? { seat: { toward: [...toward] }, place: undefined } : { seat: undefined, place: undefined, offset: undefined });
      }
    });
    syncMemberSeats();
  });
}
