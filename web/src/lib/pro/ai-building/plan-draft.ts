import { modelStore } from '../../store/model.svelte';
import type { Level } from '../../model/grid';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan, type P2 } from '../../model/building/draw-on-plan';
import { editWallSystem } from '../../model/building/wall-systems';
import { placeWallOnPlan } from '../../model/building/wall-on-plan';
import { placeSlabOnPlan } from '../../model/building/slab-on-plan';
import { openPanelsAt, panelAround } from '../../model/building/slab-panels';
import { DEFAULT_RIBS, seatSlabSystem } from '../../model/building/slab-systems';
import { patchGroupData } from '../../model/building/declare';
import { HOLLOW_CORE_WIDTH } from '../../model/building/slab-catalogue';
import { layoutCirculation } from '../../model/building/circulation';
import { placeCirculation, placeCirculationAsLoads } from '../../model/building/circulation-on-plan';
import { circulationCarried } from '../../model/building/review';
import { editCirculation } from '../../model/building/element-edits';
import { addSlabLoads, concreteId, fixBase, type BuildingPlaced } from './draft';
import type { PlanBuildingSpec, PlanStair, XY } from './plan-spec';
import { planHandoff } from '../../plan-reading/handoff.svelte';
import { matchReadStair, onReadStair } from '../../plan-reading/stair-snap';
import { cutWells, sharedArea, wellOfBox, wellOfLayout } from './stair-wells';
import type { MultiPolygon } from 'polygon-clipping';
import { insidePolygon } from '../../model/building/slab-panels';
import { slabOutlines } from '../../model/building/slab-outlines';
import polygonClipping, { type Ring } from 'polygon-clipping';

const WALL_MESH = 1;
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
function slabUnder(corners: readonly P2[], z: number): string | null {
  const ring: Ring = corners.map((p) => [p.x, p.y] as [number, number]);
  for (const o of slabOutlines()) {
    if (Math.abs(o.z - z) > 1e-6) continue;
    const shared = polygonClipping.intersection([ring], [o.pts.map((p) => [p.x, p.y] as [number, number])]);
    const area = shared.reduce((n, poly) => n + ringArea(poly[0]!) - poly.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
    if (area > OVERLAP) return o.name ?? `#${o.id}`;
  }
  return null;
}
const p2 = ([x, y]: XY): P2 => ({ x, y });

interface PlannedStair {
  i: number;
  st: PlanStair;
  where: string;
  top: string;
  /** The levels it climbs through, up to the one it arrives at: their slabs leave its well open. */
  through: Set<string>;
  well: MultiPolygon;
  /** Not laid on the engineer's reading, so the roof closes over it unless the AI left it open. */
  unasked: boolean;
  toRoof: boolean;
  dropped?: boolean;
}

/**
 * The stairs laid on the confirmed reading where they stand on it, each with the well it climbs
 * through. Refused, a stair on a read stairwell from a storey the reading does not climb from:
 * the top storey's stair goes on to the roof only when the engineer said so.
 */
function planStairs(s: PlanBuildingSpec, id: Map<string, Level>, refuse: (what: string, i: number, why: string, where: string) => void): PlannedStair[] {
  const read = planHandoff.stairs;
  const out: PlannedStair[] = [];
  s.stairs.forEach((drawn, i) => {
    const z0 = id.get(drawn.bottom)!.z, z1 = id.get(drawn.top)!.z;
    const where = `${drawn.bottom}→${drawn.top} from ${+drawn.path[0]![0].toFixed(2)}, ${+drawn.path[0]![1].toFixed(2)}`;
    const { near, at } = matchReadStair(drawn, read, z0);
    if (near.length && !at) { refuse('stair', i, `not built: the confirmed reading has no stair climbing from ${drawn.bottom} (the top storey's goes on to the roof only when the reading says so)`, where); return; }
    const st = onReadStair(drawn, read, z0);
    const layout = layoutCirculation({ path: st.path.map(p2), width: st.width, zFrom: z0, zTo: z1, riserTarget: 0.175, maxSlope: 0.08, ...(st.landingRun !== undefined ? { landingRun: st.landingRun } : {}) });
    const well = at ? wellOfBox(at.well) : wellOfLayout(layout, st.width);
    const through = new Set([...id.values()].filter((l) => l.z > z0 + 1e-6 && l.z <= z1 + 1e-6).map((l) => l.id));
    out.push({ i, st, where, top: id.get(drawn.top)!.id, through, well, unasked: !at, toRoof: !!at?.toRoof });
  });
  return out;
}

/** Whether a slab above `z` covers the middle of a well. */
function coveredAbove(well: MultiPolygon, z: number): boolean {
  const ring = well[0]?.[0];
  if (!ring) return true;
  const c = ring.reduce((m, p) => ({ x: m.x + p[0] / ring.length, y: m.y + p[1] / ring.length }), { x: 0, y: 0 });
  return slabOutlines().some((o) => o.z > z + 1e-6 && insidePolygon(c, o.pts) && !(o.holes ?? []).some((h) => insidePolygon(c, h)));
}

function ccw(pts: P2[]): P2[] {
  const a = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0);
  return a < 0 ? [...pts].reverse() : pts;
}

/** The building placed with the plan drawing's own commands, in the order a person draws it: columns, walls, beams, slabs, stairs. Expects an open `modelStore.batch`. */
export function placePlanBuilding(s: PlanBuildingSpec): BuildingPlaced & { refused: string[] } {
  const levels: Level[] = s.levels.map((l, k) => ({ id: `ai-l${k}`, name: l.name, z: l.z }));
  const id = new Map(levels.map((l) => [l.name, l]));
  const base = levels[0]!.name;
  modelStore.setGrid({ axes: [], levels });
  const materialId = concreteId();
  const out = { columns: 0, beams: 0, slabs: 0, walls: 0, supports: 0, floorLoads: 0, refused: [] as string[] };
  const refuse = (what: string, i: number, why: string, where: string) => out.refused.push(`${what} ${i + 1} (${where}): ${why}`);
  const at = ([x, y]: XY) => `${+x.toFixed(2)}, ${+y.toFixed(2)}`;

  s.columns.forEach((c, i) => {
    const r = placeColumnOnPlan({ footprint: footprintAt(p2(c.at), c.b, c.h, c.angle, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: id.get(c.from)!.id, levelTo: id.get(c.to)!.id, materialId, typology: 'concrete', fixBase: c.from === base });
    if (r.refused) refuse('column', i, r.refused, `${c.from}→${c.to} at ${at(c.at)}`); else out.columns++;
  });
  // An infill or a partition is placed as masonry first: what carries it is drawn after it.
  const carried: Array<{ i: number; group: number }> = [];
  s.walls.forEach((w, i) => {
    const later = w.type === 'infill' || w.type === 'partition';
    const r = placeWallOnPlan({ a: p2(w.from), b: p2(w.to), thickness: w.thickness, levels, levelFrom: id.get(w.bottom)!.id, levelTo: id.get(w.top)!.id, materialId, meshSize: WALL_MESH, typology: later ? 'masonry' : w.type, fixBase: w.bottom === base });
    if (r.refused) refuse('wall', i, r.refused, `${w.bottom}→${w.top} ${at(w.from)} to ${at(w.to)}`); else out.walls++;
    if (later && r.groups[0] !== undefined) carried.push({ i, group: r.groups[0] });
  });
  s.beams.forEach((b, i) => {
    const r = placeBeamOnPlan({ a: p2(b.from), b: p2(b.to), width: b.b, height: b.h, level: id.get(b.level)!, materialId, typology: b.flat ? 'flat' : 'dropped', topFlush: true });
    if (r.refused) refuse('beam', i, r.refused, `${b.level} ${at(b.from)} to ${at(b.to)}`); else out.beams++;
  });
  const stairs = planStairs(s, id, refuse);
  const top = levels[levels.length - 1]!;
  s.slabs.forEach((sl, i) => {
    const level = id.get(sl.level)!;
    const where = `${sl.level} at ${at(sl.at ?? sl.outline![0]!)}`;
    const found = sl.outline ? sl.outline.map(p2) : panelAround(p2(sl.at!), level.z) ?? panelAround(p2(sl.at!), level.z, openPanelsAt(level.z));
    if (!found) { refuse('slab', i, 'noPanel', where); return; }
    const ring = found.map((p) => [p.x, p.y] as [number, number]);
    for (const p of stairs) {
      if (!p.unasked || p.dropped || level.id !== top.id || p.top !== top.id || sharedArea(ring, p.well) <= 0.15) continue;
      p.dropped = true;
      refuse('stair', p.i, 'not built: it would climb into the closed roof; a stair goes on to the roof only when asked, under a bulkhead', p.where);
    }
    const wells = stairs.filter((p) => !p.dropped && p.through.has(level.id));
    const cut = cutWells(ring, wells.map((p) => p.well));
    if (cut.kind === 'open') { refuse('slab', i, 'left out: it lies over a stair well, which stays open', where); return; }
    if (cut.kind === 'hole') { refuse('slab', i, 'left out: a stair climbs through its middle; close the well with beams so the slab stops at them', where); return; }
    if (cut.kind === 'pieces') refuse('slab', i, 'cut around the stair well, which stays open', where);
    for (const piece of cut.kind === 'pieces' ? cut.pieces.map((r) => r.map(([x, y]) => ({ x, y }))) : [found]) {
      const under = slabUnder(piece, level.z);
      if (under) { refuse('slab', i, `overlaps ${under}`, where); continue; }
      const r = placeSlabOnPlan({ corners: ccw(piece), level, thickness: sl.thickness, materialId, typology: sl.type });
      if (r.refused || r.groupId === undefined) { refuse('slab', i, r.refused ?? 'shape', where); continue; }
      if (sl.type === 'hollowCore') patchGroupData(r.groupId, { precast: { depth: sl.thickness, width: HOLLOW_CORE_WIDTH } });
      if (sl.type !== 'solid') seatSlabSystem(r.groupId, sl.type, { ...DEFAULT_RIBS, h: Math.max(sl.thickness, 0.15) }, sl.direction ?? 0);
      out.slabs++;
    }
  });
  stairs.forEach((p) => {
    if (p.dropped) return;
    const { st, i } = p;
    const risers = st.risers ? Object.fromEntries(st.risers.flatMap((r, k) => (r === null ? [] : [[k, r] as const]))) : undefined;
    const spec = {
      path: st.path.map(p2), width: st.width, zFrom: id.get(st.bottom)!.z, zTo: id.get(st.top)!.z, riserTarget: 0.175, maxSlope: 0.08,
      ...(risers && Object.keys(risers).length ? { risers } : {}), ...(st.landingRun !== undefined ? { landingRun: st.landingRun } : {}),
    };
    const layout = layoutCirculation(spec);
    const live = Math.max(s.liveLoad, STAIR_LIVE);
    const plates = st.plates ? placeCirculation(spec, layout, { materialId, waist: 0.15, live, landing: st.landing }) : null;
    let placed = plates ? plates.created > 0 : placeCirculationAsLoads(spec, layout, { materialId, waist: 0.15, live }).loads > 0;
    if (plates?.groupId !== undefined && !circulationCarried(plates.groupId)) {
      placed = editCirculation(plates.groupId, { asLoads: true }, materialId) !== null;
      if (placed) refuse('stair', i, 'put on its supports as loads: its head rests on no beam or wall', `${st.bottom}→${st.top} from ${at(st.path[0]!)}`);
    }
    if (!placed) refuse('stair', i, 'layout', `${st.bottom}→${st.top} from ${at(st.path[0]!)}`);
    for (const why of plates?.landing?.refused ?? []) refuse('stair', i, `landing left free (${why})`, `${st.bottom}→${st.top} from ${at(st.path[0]!)}`);
    if (placed && p.toRoof && !coveredAbove(p.well, id.get(st.top)!.z)) refuse('stair', i, 'climbs on to the roof with no bulkhead over its well: the roof is left open there', p.where);
  });

  fixBase(levels[0]!.z);
  const slabLevels = new Set(s.slabs.map((x) => x.level));
  out.floorLoads = addSlabLoads(s.levels.filter((l) => slabLevels.has(l.name)), s.deadLoad, s.liveLoad);
  for (const c of carried) {
    const w = s.walls[c.i]!;
    const why = editWallSystem(c.group, { typology: w.type });
    if (why) refuse('wall', c.i, `kept as load-bearing masonry (${why})`, `${w.bottom}→${w.top} ${at(w.from)} to ${at(w.to)}`);
  }
  out.supports = modelStore.supports.size;
  return out;
}
