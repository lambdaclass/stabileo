import { modelStore } from '../../store/model.svelte';
import { seatMembers } from '../../store/member-seats';
import { dot, unit, type Vec3 } from '../solids';
import { k3 } from './fab';
import { depthOf, widthOf } from './profile';
import type { SteelJoint, SteelModel } from './types';

/** Whether bars lie over a roof or a floor, or against a wall. */
export const lieFlat = (j: SteelJoint): boolean => Math.abs(j.side?.[2] ?? 1) > 0.5;
/** The side a bar is told to rest on: over or under what carries it, or outside or inside the wall. `isOut`, whether `side` looks out of it. */
export function towardOf(side: Vec3, out: boolean, isOut = true): Vec3 {
  const flat = Math.abs(side[2]) > 0.5;
  return k3(flat ? [0, 0, 1] : unit([side[0], side[1], 0]), out === (flat || isOut) ? 1 : -1);
}

/** The seats told together with one: every bar of its profile that lies on the same side of a roof, or of a wall, whatever each carries. */
export function likeSeat(j: SteelJoint, model: SteelModel): SteelJoint[] {
  const profile = (o: SteelJoint) => { const p = model.bars.get(o.bars[0]!)?.profile; return p && [p.shape, depthOf(p).toFixed(4), widthOf(p).toFixed(4), p.tw].join(); }, asked = j.why === 'sideNotStated';
  return model.joints.filter((o) => o.kind === 'seat' && o.out === j.out && lieFlat(o) === lieFlat(j) && (o.why === 'sideNotStated') === asked && profile(o) === profile(j));
}

/** Tells the analysis which side the bars of these joints rest on: they go to their real height, in one undo step. */
export function restBars(joints: readonly SteelJoint[], model: SteelModel, out: boolean): void {
  const ways: Array<{ toward: Vec3; ids: Set<number> }> = [];
  for (const j of joints) for (const id of j.bars) {
    const b = model.bars.get(id);
    if (!b || !j.side) continue;
    const toward = towardOf(j.side, out, j.out), way = ways.find((w) => dot(w.toward, toward) > 0.999) ?? ways[ways.push({ toward, ids: new Set() }) - 1]!;
    for (const e of b.elements) way.ids.add(e);
  }
  if (ways.length) modelStore.batch(() => { for (const w of ways) seatMembers(w.ids, w.toward); });
}
