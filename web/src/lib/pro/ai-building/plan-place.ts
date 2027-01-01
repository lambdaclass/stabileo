import type { Level } from '../../model/grid';
import type { P2 } from '../../model/building/draw-on-plan';
import { placeSlabOnPlan } from '../../model/building/slab-on-plan';
import { seatSlabSystem } from '../../model/building/slab-systems';
import { drawnRibs } from '../../model/building/slab-weight';
import { patchGroupData } from '../../model/building/declare';
import { HOLLOW_CORE_WIDTH } from '../../model/building/slab-catalogue';
import type { CirculationLayout, CirculationSpec } from '../../model/building/circulation';
import { endsCarried, placeCirculation, placeCirculationAsLoads, storedCirculations, type CirculationEnd } from '../../model/building/circulation-on-plan';
import { circulationCarried, circulationsOnSlabs } from '../../model/building/review';
import { editCirculationWhy } from '../../model/building/element-edits';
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
  if (sl.type !== 'solid') seatSlabSystem(r.groupId, sl.type, drawnRibs(sl.thickness), sl.direction ?? 0);
  return null;
}

const share = (e: CirculationEnd) => `${Math.round(100 * (1 - ('covered' in e ? e.covered : 0)))} %`;

/** What an end of a stair put as loads rests on, as said in a note: where its reaction goes. */
export function endLine(e: CirculationEnd, end: 'foot' | 'head'): string {
  switch (e.on) {
    case 'beam': return `its ${end} on the beam under it`;
    case 'slab': return `its ${end} on slab ${e.slab}`;
    case 'ground': return e.covered > 0 ? `its ${end} partly on a beam, the rest into the ground` : `its ${end} into the ground`;
    case 'nothing': return `its ${end} on nothing for ${share(e)} of its width${e.slab ? ` (it is at the edge of slab ${e.slab}, which has no room to take it there)` : ''}`;
  }
}

/** Why an end of a stair cannot be put as loads, and what would let it. */
function lostLine(e: CirculationEnd, end: 'foot' | 'head', slab: string | null): string {
  return `put as loads, ${endLine(e, end)}: no beam runs under it${e.on === 'nothing' && e.slab ? '' : ' and no slab takes it'}. Draw a beam under its ${end}${slab ? `, or join it to slab ${slab} in the review` : ''}`;
}

/**
 * A stair placed from its spec and layout, as plates or as loads; what placing it noted, whether
 * it stands, and `problems`: where the model is other than the stair asks, so the draft is not
 * called done. As plates and carried by nothing it shares nodes with, it is put as loads only if
 * each end's reaction then goes somewhere (a beam under all its width, a slab, the ground); else
 * it stays as plates, which the review stops at, saying which end and what would carry it. As
 * loads from the start, an end whose reaction would go on nothing is kept, with that said, so the
 * model can be solved to look at but is never taken as complete.
 */
export function placeStair(st: PlanStair, spec: CirculationSpec, layout: CirculationLayout, materialId: number, liveLoad: number): { placed: boolean; notes: string[]; problems: string[] } {
  const notes: string[] = [], problems: string[] = [];
  const live = Math.max(liveLoad, STAIR_LIVE);
  const plates = st.plates ? placeCirculation(spec, layout, { materialId, waist: 0.15, live, landing: st.landing }) : null;
  let placed = !!plates && plates.created > 0;
  if (!plates) {
    const r = placeCirculationAsLoads(spec, layout, { materialId, waist: 0.15, live });
    placed = r.groupId !== undefined;
    if (placed) {
      (['foot', 'head'] as const).forEach((end, k) => { if (!endsCarried([r.ends[k]])) problems.push(lostLine(r.ends[k], end, null)); });
      if (!problems.length) notes.push(`put as loads: ${endLine(r.ends[0], 'foot')}, ${endLine(r.ends[1], 'head')}`);
    }
  }
  if (plates?.groupId !== undefined && !circulationCarried(plates.groupId)) {
    const slab = circulationsOnSlabs().find((c) => c.group === plates.groupId)?.slab ?? null;
    const r = editCirculationWhy(plates.groupId, { asLoads: true }, materialId);
    if ('id' in r) {
      const ends = storedCirculations().find((c) => c.id === r.id)?.circulation.asLoads?.ends;
      notes.push(`put on its supports as loads: as plates it shares no node with what carries its head${ends ? `; ${endLine(ends[0], 'foot')}, ${endLine(ends[1], 'head')}` : ''}`);
    } else if (r.refused === 'transfer') {
      (['foot', 'head'] as const).forEach((end, k) => { if (!endsCarried([r.ends[k]])) problems.push(`${lostLine(r.ends[k], end, slab)}; it stays as plates${slab ? ` resting on slab ${slab} without sharing its mesh, which the analysis stops at until it is joined or carried` : ' that land on nothing, which the review stops at'}`); });
    } else problems.push('it stays as plates, which nothing carries at its head: it could not be laid out again as loads');
  }
  if (!placed) notes.push('layout');
  for (const why of plates?.landing?.refused ?? []) notes.push(`landing left free (${why})`);
  return { placed, notes, problems };
}
