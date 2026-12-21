import type { PlanStair, XY } from '../pro/ai-building/plan-spec';
import type { ReadStair } from './to-structure';

const REACH = 0.5;
/** How far a level may lie from the floor a stair was read on and still be that floor, m. */
const SAME_FLOOR = 0.05;

/**
 * The read stairs a stair the AI wrote stands on (most of its walking line inside their well), and
 * the one of them that climbs from its storey: by name, or by the elevation `bottomZ` of its foot.
 */
export function matchReadStair(st: PlanStair, read: readonly ReadStair[], bottomZ?: number): { near: ReadStair[]; at: ReadStair | null } {
  const inside = (r: ReadStair, p: XY) => p[0] >= r.well.min[0] - REACH && p[0] <= r.well.max[0] + REACH && p[1] >= r.well.min[1] - REACH && p[1] <= r.well.max[1] + REACH;
  const near = read.filter((r) => st.path.filter((p) => inside(r, p)).length * 2 >= st.path.length);
  const at = near.find((x) => x.storey === st.bottom || (bottomZ !== undefined && x.elevationM !== undefined && Math.abs(x.elevationM - bottomZ) <= SAME_FLOOR)) ?? null;
  return { near, at };
}

/**
 * A stair the AI wrote laid on the stair the engineer's reading gives where it stands: its walking
 * line, width, risers and landing are the reading's, so its landing sits where the drawing puts it.
 * The stair as written when no read stair takes in most of its walking line.
 */
export function onReadStair(st: PlanStair, read: readonly ReadStair[], bottomZ?: number): PlanStair {
  const { near, at } = matchReadStair(st, read, bottomZ);
  const r = at ?? near[0];
  if (!r) return st;
  return {
    path: r.path.map((p) => [p[0], p[1]] as XY), width: r.width, bottom: st.bottom, top: st.top, plates: st.plates, landing: st.landing,
    ...(r.risers ? { risers: r.risers } : {}),
    ...(r.landingRun !== null ? { landingRun: r.landingRun } : {}),
  };
}
