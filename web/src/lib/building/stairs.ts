import { planDifference, planIntersection, planUnion, polygonArea, type PlanPolygon, type XY } from '../engine/physical/physical-frame';
import { dropUnusedNodes, placeCirculation, storedCirculations } from '../model/building/circulation-on-plan';
import { flightCorners3, layoutCirculation, type CirculationIssue, type CirculationLayout, type CirculationSpec } from '../model/building/circulation';
import '../model/building/stair-join';
import { stairPlan, type StairPlan } from '../model/building/stair-plan';
import { slabOutlines, type SlabOutline } from '../model/building/slab-outlines';
import { modelStore } from '../store/model.svelte';
import { setPlateHoles, setPlateLoops } from '../store/physical-plates';
import { planPolygon } from './building';
import type { StructureProblem } from './edit-structure';
import { concreteFor, currentBuilding, levelAbove, tryStructure } from './project';
import type { P2 } from './wall-bodies';

/** Clear height kept over the steps, m: where the slab above would be lower it is opened. */
export const HEADROOM = 2.1;

const levels = () => currentBuilding().levels;
export const stairSpec = (path: P2[], levelId: string, width: number): CirculationSpec | null => {
  const from = levels().find((l) => l.id === levelId), to = levelAbove(levelId, levels());
  return from && to && path.length > 1 ? { path, width, zFrom: from.z, zTo: to.z, riserTarget: 0.175, maxSlope: 0.08 } : null;
};

export interface StairPlaced { groupId: number; issues: CirculationIssue[]; /** m² opened in the slabs over it. */ opened: number; /** A slab still closes part of the way up. */ covered: boolean }

/**
 * A stair up to the next level along its walking line, as PRO builds it: plates that are calculated,
 * with their live load. The slabs over it are opened where a person would hit them.
 */
export function addStair(path: P2[], levelId: string, o: { width: number; waist: number; live: number }): StairPlaced | { problem: StructureProblem } {
  const materialId = concreteFor('slab'), spec = stairSpec(path, levelId, o.width);
  if (materialId === null) return { problem: 'material' };
  if (!spec) return { problem: 'level' };
  if (!(o.width >= 0.5 && o.waist >= 0.08)) return { problem: 'size' };
  const layout = layoutCirculation(spec);
  if (!layout.flights.length || layout.issues.some((i) => i.kind === 'tooShort' || i.kind === 'noRise')) return { problem: 'shape' };
  const r = tryStructure(() => placeStair(spec, { ...o, materialId }), (x) => x === null);
  return r ?? { problem: 'shape' };
}

function placeStair(spec: CirculationSpec, o: { materialId: number; waist: number; live: number }): StairPlaced | null {
  const layout = layoutCirculation(spec), s = placeCirculation(spec, layout, { ...o, joined: slabsAt(spec.zTo).length + slabsAt(spec.zFrom).length > 0 });
  if (s.groupId === undefined) return null;
  restFoot(s.groupId, spec.zFrom);
  let opened = 0, covered = false;
  for (const slab of slabsAt(spec.zTo)) { const n = openSlab(slab, wayUp(layout, spec.width, spec.zTo, slab.depth)); opened += n.opened; covered ||= n.left; }
  return { groupId: s.groupId, issues: layout.issues, opened, covered };
}

/** The stairs to draw on a level's plan: those that start there, cut, and those that come up to it. */
export function stairsOnPlan(levelId: string, cut: number): { stairs: Array<{ uid: string; plan: StairPlan }>; below: Array<{ uid: string; plan: StairPlan }> } {
  const b = currentBuilding(), z = b.levels.find((l) => l.id === levelId)?.z;
  if (z === undefined) return { stairs: [], below: [] };
  const all = storedCirculations().map((s) => ({ s, lo: Math.min(s.circulation.zFrom, s.circulation.zTo), hi: Math.max(s.circulation.zFrom, s.circulation.zTo) })), drawn = (l: typeof all, at: number) => l.map(({ s }) => ({ uid: b.elements.find((e) => e.ref === `g${s.id}`)?.uid ?? '', plan: stairPlan(s.layout, s.circulation.width, at, s.circulation.path) }));
  return { stairs: drawn(all.filter((x) => x.lo <= z + 1e-3 && x.hi > z + 0.1), z + cut), below: drawn(all.filter((x) => Math.abs(x.hi - z) < 1e-3), z + 100) };
}

const between = (z0: number, z1: number) => storedCirculations().filter((s) => Math.abs(Math.min(s.circulation.zFrom, s.circulation.zTo) - z0) < 1e-3 && Math.abs(Math.max(s.circulation.zFrom, s.circulation.zTo) - z1) < 1e-3);

/** The stairs of a storey on others of its height, as part of the edit that copies it. How many. */
export function copyStairs(from: { z0: number; z1: number }, to: ReadonlyArray<{ z0: number; z1: number }>): number {
  let n = 0;
  for (const s of between(from.z0, from.z1)) for (const t of to) {
    const same = (x: ReturnType<typeof between>[number]) => JSON.stringify(x.circulation.path) === JSON.stringify(s.circulation.path), q = modelStore.quads.get(s.quads[0] ?? -1);
    if (!q || between(t.z0, t.z1).some(same)) continue;
    const { uid: _u, live, joined: _j, landing: _l, ...spec } = s.circulation as typeof s.circulation & { uid?: string; live?: number; joined?: boolean; landing?: unknown }, up = spec.zTo >= spec.zFrom;
    if (placeStair({ ...(spec as unknown as CirculationSpec), zFrom: up ? t.z0 : t.z1, zTo: up ? t.z1 : t.z0 }, { materialId: q.materialId, waist: q.thickness, live: live ?? 0 })) n++;
  }
  return n;
}

/** A slab drawn over stairs that were there first is opened for them and meshed with them. */
export function openForStairs(slabId: number): void {
  const slab = slabOutlines().find((s) => s.id === slabId);
  if (!slab) return;
  for (const s of storedCirculations()) {
    if (Math.abs(Math.max(s.circulation.zFrom, s.circulation.zTo) - slab.z) > 1e-3) continue;
    const now = slabOutlines().find((x) => x.id === slabId)!, cut = openSlab(now, wayUp(s.layout, s.circulation.width, slab.z, slab.depth));
    const g = cut.opened || cut.left ? modelStore.model.groups.get(s.id) : undefined;
    if (g) modelStore.setGroupData(g.id, { ...(g.data ?? {}), circulation: { ...s.circulation, joined: true } });
  }
}

const slabsAt = (z: number): SlabOutline[] => slabOutlines().filter((s) => Math.abs(s.z - z) < 1e-3);
const toPolygon = (s: SlabOutline): PlanPolygon => planPolygon(s.pts, s.holes);

/** The plan of the steps and landings that lack headroom under a slab at `z`. */
export function wayUp(layout: CirculationLayout, width: number, z: number, depth: number): PlanPolygon[] {
  const limit = z - depth - HEADROOM, out: PlanPolygon[] = [], runs: P2[] = [], wells: PlanPolygon[] = [];
  for (const f of layout.flights) {
    const [lo, hi] = f.zB >= f.zA ? [f.zA, f.zB] : [f.zB, f.zA];
    if (hi <= limit) continue;
    const c = flightCorners3(f, width), k = lo >= limit ? 0 : (limit - lo) / (hi - lo), low = c.filter((p) => Math.abs(p.z - lo) < 1e-6), high = c.filter((p) => Math.abs(p.z - hi) < 1e-6);
    if (low.length !== 2 || high.length !== 2) continue;
    const near = (p: P2) => high.reduce((a, b) => (Math.hypot(a.x - p.x, a.y - p.y) <= Math.hypot(b.x - p.x, b.y - p.y) ? a : b)), at = (p: P2): P2 => { const q = near(p); return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k }; };
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1; runs.push({ x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L });
    out.push(planPolygon([at(low[0]!), near(low[0]!), near(low[1]!), at(low[1]!)]));
  }
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < runs.length; j++) { const w = well(out[i]!.outer, out[j]!.outer, runs[i]!, runs[j]!); if (w) wells.push(w); }
  out.push(...wells);
  for (const l of layout.landings) if (l.z > limit) out.push(planPolygon(l.corners));
  return out.length > 1 ? planUnion(out) : out;
}

/** A well narrower than this between two flights side by side is opened with them: nobody builds the strip of slab left there. */
const WELL = 0.6;
function well(a: readonly XY[], b: readonly XY[], u: P2, v: P2): PlanPolygon | null {
  if (Math.abs(u.x * v.y - u.y * v.x) > 0.02) return null;
  const span = (r: readonly XY[], d: P2) => { const k = r.map(([x, y]) => x * d.x + y * d.y); return [Math.min(...k), Math.max(...k)] as const; }, n = { x: -u.y, y: u.x };
  const [a0, a1] = span(a, u), [b0, b1] = span(b, u), [p0, p1] = span(a, n), [q0, q1] = span(b, n), lo = Math.max(a0, b0), hi = Math.min(a1, b1), [g0, g1] = p1 <= q0 ? [p1, q0] : [q1, p0];
  if (hi - lo < 0.05 || g1 - g0 < 1e-3 || g1 - g0 > WELL) return null;
  const at = (s: number, k: number): P2 => ({ x: u.x * s + n.x * k, y: u.y * s + n.y * k });
  return planPolygon([at(lo, g0), at(hi, g0), at(hi, g1), at(lo, g1)]);
}

const nodeAt = (x: number, y: number, z: number): number => {
  for (const n of modelStore.nodes.values()) if (Math.abs(n.x - x) < 1e-3 && Math.abs(n.y - y) < 1e-3 && Math.abs((n.z ?? 0) - z) < 1e-3) return n.id;
  return modelStore.addNode(x, y, z);
};

/** Takes a way up out of a slab, with the nodes the stair's head already has so that the two stay joined. */
function openSlab(slab: SlabOutline, way: readonly PlanPolygon[]): { opened: number; left: boolean } {
  const own = toPolygon(slab), shut = way.length ? planIntersection([own], way as PlanPolygon[]).reduce((s, p) => s + polygonArea(p), 0) : 0;
  if (shut < 0.02) return { opened: 0, left: false };
  const rest = planDifference([own], way as PlanPolygon[]), loop = (r: readonly XY[]) => r.map(([x, y]) => nodeAt(x, y, slab.z));
  if (rest.length !== 1) return { opened: 0, left: true };
  const problem = setPlateLoops(slab.id, loop(rest[0]!.outer), rest[0]!.holes.map(loop));
  return problem ? { opened: 0, left: true } : { opened: shut, left: false };
}

/** Cuts holes of a given outline in a slab; whether they were. */
export function cutSlab(slabId: number, holes: ReadonlyArray<readonly P2[]>): boolean {
  const slab = slabOutlines().find((s) => s.id === slabId);
  return !!slab && holes.length > 0 && openSlab(slab, holes.map((h) => planPolygon(h))).opened > 0;
}

/** Closes the holes of a slab that are still of one of these outlines. How many. */
export function closeHoles(slabId: number, outlines: ReadonlyArray<readonly P2[]>): number {
  const slab = slabOutlines().find((s) => s.id === slabId);
  return slab ? closeIn(slab, (h) => outlines.some((o) => sameArea(planPolygon(h), [planPolygon(o)]))) : 0;
}

const areaOf = (ps: readonly PlanPolygon[]): number => ps.reduce((t, q) => t + polygonArea(q), 0);
const sameArea = (p: PlanPolygon, way: readonly PlanPolygon[]): boolean => { const a = polygonArea(p); return Math.abs(areaOf(planIntersection([p], way as PlanPolygon[])) - a) < 1e-3 && Math.abs(areaOf(way) - a) < 1e-3; };
function closeIn(slab: SlabOutline, gone: (hole: readonly P2[]) => boolean): number {
  const keep = slab.holes.filter((h) => !gone(h)), dropped = slab.holes.filter(gone);
  if (!dropped.length) return 0;
  const nodes = dropped.flat().map((p) => nodeAt(p.x, p.y, slab.z));
  if (setPlateHoles(slab.id, keep.map((h) => h.map((p) => nodeAt(p.x, p.y, slab.z))))) return 0;
  dropUnusedNodes(nodes);
  return dropped.length;
}

export interface StairOver { layout: CirculationLayout; width: number; z: number }
export const stairsOf = (groups: readonly number[]): StairOver[] => storedCirculations().filter((s) => groups.includes(s.id) || s.groups.some((g) => groups.includes(g))).map((s) => ({ layout: s.layout, width: s.circulation.width, z: Math.max(s.circulation.zFrom, s.circulation.zTo) }));

/** Closes the hole a stair had over it, when it is still as it was opened. */
export function closeOver(s: StairOver): void {
  for (const slab of slabsAt(s.z)) { const way = wayUp(s.layout, s.width, s.z, slab.depth); closeIn(slab, (h) => sameArea(planPolygon(h), way)); }
}

/** A stair that starts on the lowest level stands on the ground, pinned, as a column does there fixed. */
function restFoot(groupId: number, z: number): void {
  if (Math.abs(z - Math.min(...levels().map((l) => l.z))) > 1e-6) return;
  const held = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
  for (const n of new Set((modelStore.model.groups.get(groupId)?.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)?.nodes ?? []))) if (!held.has(n) && Math.abs((modelStore.nodes.get(n)?.z ?? 0) - z) < 1e-6) modelStore.addSupport(n, 'pinned3d');
}

/** The supports a stair stood on, once nothing else uses their nodes. */
export function dropFeet(nodes: ReadonlySet<number>): void {
  const used = new Set([...[...modelStore.elements.values()].flatMap((e) => [e.nodeI, e.nodeJ]), ...[...modelStore.quads.values(), ...modelStore.plates.values()].flatMap((q) => q.nodes)]);
  for (const s of [...modelStore.supports.values()]) if (nodes.has(s.nodeId) && !used.has(s.nodeId)) modelStore.removeSupport(s.id);
  dropUnusedNodes(nodes);
}
