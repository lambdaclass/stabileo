import { modelStore } from '../../store/model.svelte';
import type { Level } from '../../model/grid';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../model/building/draw-on-plan';
import { editWallSystem } from '../../model/building/wall-systems';
import { placeWallOnPlan } from '../../model/building/wall-on-plan';
import { openPanelsAt, panelAround } from '../../model/building/slab-panels';
import { layoutCirculation } from '../../model/building/circulation';
import { addSlabLoads, concreteId, fixBase, type BuildingPlaced } from './draft';
import type { PlanBuildingSpec, XY } from './plan-spec';
import type { ConfirmedReading } from '../../plan-reading/stair-study';
import { placeOnReading } from './plan-on-reading';
import { p2, placeSlab, placeStair } from './plan-place';
import { placedSlabs, slabsOverWell, type PlacedSlab, type RoofExit } from './stair-checks';
import { wellOfLayout } from './stair-wells';

const WALL_MESH = 1;

export interface PlanBuildingPlaced extends BuildingPlaced {
  /** What placing left out or changed, as warnings. */
  refused: string[];
  /** Where the building is other than asked (a slab left over a stair, an exit to the roof incomplete): errors. */
  problems: string[];
  exits: RoofExit[];
}

/**
 * The building placed with the plan drawing's own commands, in the order a person draws it:
 * columns, walls, beams, slabs, stairs. With a confirmed reading its slabs and stairs keep to it
 * (`placeOnReading`); without one, as written. Expects an open `modelStore.batch`.
 */
export function placePlanBuilding(s: PlanBuildingSpec, opts: { reading?: ConfirmedReading | null } = {}): PlanBuildingPlaced {
  const levels: Level[] = s.levels.map((l, k) => ({ id: `ai-l${k}`, name: l.name, z: l.z }));
  const id = new Map(levels.map((l) => [l.name, l]));
  const base = levels[0]!.name;
  modelStore.setGrid({ axes: [], levels });
  const materialId = concreteId();
  const out: PlanBuildingPlaced = { columns: 0, beams: 0, slabs: 0, walls: 0, supports: 0, floorLoads: 0, refused: [], problems: [], exits: [] };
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
  if (opts.reading) {
    const r = placeOnReading(s, levels, opts.reading, materialId);
    out.slabs += r.slabs;
    out.refused.push(...r.refused);
    out.problems.push(...r.problems);
    out.exits.push(...r.exits);
  } else {
    s.slabs.forEach((sl, i) => {
      const level = id.get(sl.level)!;
      const where = `${sl.level} at ${at(sl.at ?? sl.outline![0]!)}`;
      const corners = sl.outline ? sl.outline.map(p2) : panelAround(p2(sl.at!), level.z) ?? panelAround(p2(sl.at!), level.z, openPanelsAt(level.z));
      if (!corners) { refuse('slab', i, 'noPanel', where); return; }
      const why = placeSlab(sl, level, corners, materialId);
      if (why) refuse('slab', i, why, where); else out.slabs++;
    });
    let slabs: PlacedSlab[] | undefined;
    s.stairs.forEach((st, i) => {
      const risers = st.risers ? Object.fromEntries(st.risers.flatMap((r, k) => (r === null ? [] : [[k, r] as const]))) : undefined;
      const spec = {
        path: st.path.map(p2), width: st.width, zFrom: id.get(st.bottom)!.z, zTo: id.get(st.top)!.z, riserTarget: 0.175, maxSlope: 0.08,
        ...(risers && Object.keys(risers).length ? { risers } : {}), ...(st.landingRun !== undefined ? { landingRun: st.landingRun } : {}),
      };
      const where = `${st.bottom}→${st.top} from ${at(st.path[0]!)}`;
      const layout = layoutCirculation(spec);
      const r = placeStair(st, spec, layout, materialId, s.liveLoad);
      for (const why of r.notes) refuse('stair', i, why, where);
      for (const why of r.problems) out.problems.push(`stair ${i + 1} (${where}): ${why}`);
      if (r.placed) out.problems.push(...slabsOverWell(`stair ${i + 1} (${st.bottom}→${st.top})`, wellOfLayout(layout, st.width), spec.zFrom, spec.zTo, (slabs ??= placedSlabs())));
    });
  }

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
