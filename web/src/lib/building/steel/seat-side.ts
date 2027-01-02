import { modelStore } from '../../store/model.svelte';
import { seatMembers } from '../../store/member-seats';
import { dot, unit, type Vec3 } from '../solids';
import { k3 } from './fab';
import type { SteelJoint, SteelModel } from './types';

/** Whether bars lie over a roof or a floor, or against a wall. */
export const lieFlat = (j: SteelJoint): boolean => Math.abs(j.side?.[2] ?? 1) > 0.5;
/** The side a bar is told to rest on: over or under what carries it, or outside or inside the wall. */
export function towardOf(side: Vec3, out: boolean): Vec3 {
  const flat = Math.abs(side[2]) > 0.5;
  return k3(flat ? [0, 0, 1] : unit([side[0], side[1], 0]), out ? 1 : -1);
}

/** Tells the analysis which side the bars of these joints rest on: they go to their real height, in one undo step. */
export function restBars(joints: readonly SteelJoint[], model: SteelModel, out: boolean): void {
  const ways: Array<{ toward: Vec3; ids: Set<number> }> = [];
  for (const j of joints) for (const id of j.bars) {
    const b = model.bars.get(id);
    if (!b || !j.side) continue;
    const toward = towardOf(j.side, out), way = ways.find((w) => dot(w.toward, toward) > 0.999) ?? ways[ways.push({ toward, ids: new Set() }) - 1]!;
    for (const e of b.elements) way.ids.add(e);
  }
  if (ways.length) modelStore.batch(() => { for (const w of ways) seatMembers(w.ids, w.toward); });
}
