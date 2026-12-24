import type { Level } from '../../model/grid';
import type { P2 } from '../../model/building/draw-on-plan';
import { placeSlabOnPlan } from '../../model/building/slab-on-plan';
import { DEFAULT_RIBS, seatSlabSystem } from '../../model/building/slab-systems';
import { patchGroupData } from '../../model/building/declare';
import { HOLLOW_CORE_WIDTH } from '../../model/building/slab-catalogue';
import type { CirculationLayout, CirculationSpec } from '../../model/building/circulation';
import { placeCirculation, placeCirculationAsLoads } from '../../model/building/circulation-on-plan';
import { circulationCarried } from '../../model/building/review';
import { editCirculation } from '../../model/building/element-edits';
import { slabOutlines } from '../../model/building/slab-outlines';
import polygonClipping, { type Ring } from 'polygon-clipping';
import type { PlanSlab, PlanStair, XY } from './plan-spec';

/** A stair's live load at least, kN/m² of plan. */
const STAIR_LIVE = 3;
/** Shared area past which a slab is on top of another, m². */
const OVERLAP = 0.05;

function ringArea(r: readonly [number, number][]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}

/** The slab already at `z` that a new outline would lie on, by name. */
export function slabUnder(corners: readonly P2[], z: number): string | null {
  const ring: Ring = corners.map((p) => [p.x, p.y] as [number, number]);
  for (const o of slabOutlines()) {
    if (Math.abs(o.z - z) > 1e-6) continue;
    const shared = polygonClipping.intersection([ring], [o.pts.map((p) => [p.x, p.y] as [number, number])]);
    const area = shared.reduce((n, poly) => n + ringArea(poly[0]!) - poly.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
    if (area > OVERLAP) return o.name ?? `#${o.id}`;
  }
  return null;
}
export const p2 = ([x, y]: XY): P2 => ({ x, y });

export function ccw(pts: P2[]): P2[] {
  const a = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0);
  return a < 0 ? [...pts].reverse() : pts;
}

/** A slab of the spec placed on `level` within `corners` (and around `holes`), or why not. */
export function placeSlab(sl: PlanSlab, level: Level, corners: P2[], materialId: number, holes: P2[][] = []): string | null {
  const under = slabUnder(corners, level.z);
  if (under) return `overlaps ${under}`;
  const r = placeSlabOnPlan({ corners: ccw(corners), level, thickness: sl.thickness, materialId, typology: sl.type, ...(holes.length ? { holes } : {}) });
  if (r.refused || r.groupId === undefined) return r.refused ?? 'shape';
  if (sl.type === 'hollowCore') patchGroupData(r.groupId, { precast: { depth: sl.thickness, width: HOLLOW_CORE_WIDTH } });
  if (sl.type !== 'solid') seatSlabSystem(r.groupId, sl.type, { ...DEFAULT_RIBS, h: Math.max(sl.thickness, 0.15) }, sl.direction ?? 0);
  return null;
}

/** A stair placed from its spec and layout, as plates or as loads; what placing it noted, and whether it stands. */
export function placeStair(st: PlanStair, spec: CirculationSpec, layout: CirculationLayout, materialId: number, liveLoad: number): { placed: boolean; notes: string[] } {
  const notes: string[] = [];
  const live = Math.max(liveLoad, STAIR_LIVE);
  const plates = st.plates ? placeCirculation(spec, layout, { materialId, waist: 0.15, live, landing: st.landing }) : null;
  let placed = plates ? plates.created > 0 : placeCirculationAsLoads(spec, layout, { materialId, waist: 0.15, live }).loads > 0;
  if (plates?.groupId !== undefined && !circulationCarried(plates.groupId)) {
    placed = editCirculation(plates.groupId, { asLoads: true }, materialId) !== null;
    if (placed) notes.push('put on its supports as loads: its head rests on no beam or wall');
  }
  if (!placed) notes.push('layout');
  for (const why of plates?.landing?.refused ?? []) notes.push(`landing left free (${why})`);
  return { placed, notes };
}

