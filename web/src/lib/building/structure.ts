import { modelStore, type Element } from '../store/model.svelte';
import { concreteShells, isCastConcrete, physicalLayersOf, projectPhysicalFrame } from '../store/physical-frame';
import { physicalGroups } from '../store/physical';
import { slabOutlines } from '../model/building/slab-outlines';
import { storedCirculations } from '../model/building/circulation-on-plan';
import { wallLine } from '../model/building/wall-systems';
import { memberReferenceLine } from '../engine/member-offsets';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { netOfFrame, planDifference, type PhysicalFrame, type PlanPolygon, type XY } from '../engine/physical/physical-frame';
import { createSectionShapes, OUTLINE_CURVE_SEGMENTS } from '../three/section-profiles';
import { sortedLevels, type Level } from '../model/grid';
import { familyOfMaterial } from '../model/building/typology-defaults';
import type { ElementKind } from './register';
import { stairSolids } from './stair-solids';
import { add, asPrism, cross, prism, prismsOf, sub, tidySolids, unit, withoutPrisms, type Solid, type Vec3 } from './solids';
import { wallFootprints, wallLayers, type OpeningBox, type WallLine } from './wall-bodies';

/** A piece of the structure as it is built: one storey of a column or a wall, a whole beam, a slab. */
export interface StructurePiece {
  ref: string;
  kind: ElementKind;
  mark: string;
  levelId: string;
  topLevelId?: string;
  typology?: string;
  section?: string;
  material?: string;
  materialId?: number;
  groupId?: number;
  elements: number[];
  shells: string[];
  solids: Solid[];
  /** The centre line in plan of a beam or a wall. */
  axis?: { a: { x: number; y: number }; b: { x: number; y: number } };
  wall?: WallLine;
  openings?: OpeningBox[];
  thickness?: number;
  /** The flights of a stair or a ramp, from the bottom. */
  flights?: Array<{ risers: number; rise: number; run: number }>;
  /** The way up it was drawn by, with its clear width and the depth of its slab. */
  way?: { path: Array<{ x: number; y: number }>; width: number; waist: number };
  /** The two ends of a column or a beam in the calculation model. */
  nodes?: [Vec3, Vec3];
  /** The outline a slab was drawn by, to the axes, before the frame is taken out of it. */
  outline?: { points: Array<{ x: number; y: number }>; holes: Array<Array<{ x: number; y: number }>> };
  /** Cast on site or brought as concrete, which the site's strength records are about. */
  concrete: boolean;
  /** What the IFC of the structure calls its parts. */
  ifcIds: string[];
}

const TOL = 0.05;
const point = (id: number): Vec3 | null => { const n = modelStore.nodes.get(id); return n ? [n.x, n.y, n.z ?? 0] : null; };

export const modelLevels = (): Level[] => sortedLevels(modelStore.grid ?? undefined);

/** The level a height belongs to: the highest at or under it, or the lowest there is. */
export function levelUnder(z: number, levels: readonly Level[]): Level | undefined {
  let out = levels[0];
  for (const l of levels) if (l.z <= z + TOL) out = l;
  return out;
}
const levelNear = (z: number, levels: readonly Level[]) => levels.find((l) => Math.abs(l.z - z) < TOL);

function memberSolids(e: Element, frame: PhysicalFrame): Solid[] {
  const layers = physicalLayersOf(frame, e.id);
  if (layers) return prismsOf(layers);
  const swept = frame.member.get(e.id)?.prism;
  if (swept) return [{ base: swept.base.map((p) => [p.x, p.y, p.z]), holes: [], extrude: [swept.extrude.x, swept.extrude.y, swept.extrude.z] }];
  const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ), sec = modelStore.sections.get(e.sectionId);
  if (!a || !b || !sec) return [];
  const line = memberReferenceLine(e, a, b, modelStore.sections);
  const from: Vec3 = [line.i.x, line.i.y, line.i.z], extrude = sub([line.j.x, line.j.y, line.j.z], from);
  if (Math.hypot(...extrude) < 1e-6) return [];
  const stated = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
  const ax = computeLocalAxes3D({ ...a, z: a.z ?? 0 } as never, { ...b, z: b.z ?? 0 } as never, stated, e.rollAngle);
  const turn = ((sec.rotation ?? 0) * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
  const at = (p: { x: number; y: number }): Vec3 => {
    const y = p.x * c - p.y * s, z = p.x * s + p.y * c;
    return add(from, [ax.ey[0] * y + ax.ez[0] * z, ax.ey[1] * y + ax.ez[1] * z, ax.ey[2] * y + ax.ez[2] * z]);
  };
  return createSectionShapes(sec).map((shape) => {
    const o = shape.extractPoints(OUTLINE_CURVE_SEGMENTS);
    const open = (r: Array<{ x: number; y: number }>) => (r.length > 1 && Math.hypot(r[0]!.x - r[r.length - 1]!.x, r[0]!.y - r[r.length - 1]!.y) < 1e-9 ? r.slice(0, -1) : r);
    return { base: open(o.shape).map(at), holes: o.holes.map((h) => open(h).map(at)), extrude };
  });
}

function shellSolid(key: string): Solid | null {
  const s = key.startsWith('q') ? modelStore.quads.get(Number(key.slice(1))) : modelStore.plates.get(Number(key.slice(1)));
  const pts = s?.nodes.map(point).filter((p): p is Vec3 => !!p) ?? [];
  if (!s || pts.length < 3) return null;
  const n = unit(cross(sub(pts[1]!, pts[0]!), sub(pts[pts.length - 1]!, pts[0]!))), t = s.thickness;
  return { base: pts.map((p) => [p[0] - (n[0] * t) / 2, p[1] - (n[1] * t) / 2, p[2] - (n[2] * t) / 2]), holes: [], extrude: [n[0] * t, n[1] * t, n[2] * t] };
}

const ccw = (r: XY[]): XY[] => (r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...r].reverse() : r);
const planOf = (pts: ReadonlyArray<{ x: number; y: number }>, holes: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>>): PlanPolygon => ({
  outer: ccw(pts.map((p) => [p.x, p.y])), holes: holes.map((h) => ccw(h.map((p) => [p.x, p.y])).reverse()),
});

const isVertical = (e: Element): boolean => {
  const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
  return !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) < TOL && Math.abs((a.z ?? 0) - (b.z ?? 0)) > TOL;
};
const isLevel = (e: Element): boolean => Math.abs((modelStore.nodes.get(e.nodeI)?.z ?? 0) - (modelStore.nodes.get(e.nodeJ)?.z ?? 0)) < TOL;
const heights = (e: Element): [number, number] => { const z = [modelStore.nodes.get(e.nodeI)?.z ?? 0, modelStore.nodes.get(e.nodeJ)?.z ?? 0]; return [Math.min(...z), Math.max(...z)]; };

/** Everything the calculation model holds, as elements of the building. */
export function structurePieces(): StructurePiece[] {
  const levels = modelLevels(), frame = projectPhysicalFrame();
  const sections = modelStore.sections, materials = modelStore.materials;
  const out: StructurePiece[] = [];
  const cast = (id: number | undefined) => id !== undefined && isCastConcrete(id) && familyOfMaterial(materials.get(id)!) !== 'timber';
  const held = new Set<number>(), shellsHeld = new Set<string>();
  const levelAt = (z: number) => levelUnder(z, levels)?.id ?? '';
  const bars = (ids: readonly number[]) => ids.map((id) => modelStore.elements.get(id)).filter((e): e is Element => !!e && e.slabRib === undefined);
  const made = (e: Element | undefined) => {
    const section = e ? sections.get(e.sectionId)?.name : undefined, m = e ? materials.get(e.materialId) : undefined;
    return { ...(section ? { section } : {}), ...(m ? { material: m.name, materialId: m.id } : {}), concrete: cast(m?.id) };
  };
  const along = (list: Element[]) => {
    let best: { a: { x: number; y: number }; b: { x: number; y: number } } | undefined, far = -1;
    const ends = list.flatMap((e) => {
      const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
      if (!a || !b) return [];
      const l = memberReferenceLine(e, a, b, sections);
      return [l.i, l.j];
    });
    for (const p of ends) for (const q of ends) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d > far) { far = d; best = { a: { x: p.x, y: p.y }, b: { x: q.x, y: q.y } }; } }
    return best;
  };
  const ends = (list: readonly Element[]): { nodes?: [Vec3, Vec3] } => {
    const all = list.flatMap((e) => [point(e.nodeI), point(e.nodeJ)]).filter((p): p is Vec3 => !!p).sort((p, q) => p[2] - q[2] || p[0] - q[0] || p[1] - q[1]);
    return all.length > 1 ? { nodes: [all[0]!, all[all.length - 1]!] } : {};
  };
  const column = (list: Element[], ref: string, mark: string, extra: Partial<StructurePiece>) => {
    const z = list.map(heights), z0 = Math.min(...z.map((h) => h[0])), z1 = Math.max(...z.map((h) => h[1]));
    const top = levelNear(z1, levels)?.id;
    out.push({ ref, kind: 'column', mark, levelId: levelAt(z0), ...(top ? { topLevelId: top } : {}), ...made(list[0]), ...ends(list), elements: list.map((e) => e.id), shells: [], solids: tidySolids(list.flatMap((e) => memberSolids(e, frame))), ifcIds: list.map((e) => `m:${e.id}`), ...extra });
  };
  const beam = (list: Element[], ref: string, mark: string, kind: 'beam' | 'brace', extra: Partial<StructurePiece>) => {
    const axis = along(list);
    out.push({ ref, kind, mark, levelId: levelAt(Math.min(...list.map((e) => heights(e)[kind === 'beam' ? 1 : 0]))), ...made(list[0]), ...ends(list), elements: list.map((e) => e.id), shells: [], solids: tidySolids(list.flatMap((e) => memberSolids(e, frame))), ...(axis ? { axis } : {}), ifcIds: list.map((e) => `m:${e.id}`), ...extra });
  };

  const stairs = storedCirculations(), stairGroups = new Map(stairs.flatMap((s) => s.groups.map((g) => [g, s] as const)));
  const outlines = new Map(slabOutlines().map((o) => [o.id, o]));
  const wallPieces: StructurePiece[] = [];
  for (const g of physicalGroups()) {
    const list = bars(g.members.elements ?? []);
    const shells = [...(g.members.quads ?? []).map((q) => `q${q}`), ...(g.members.plates ?? []).map((p) => `p${p}`)];
    for (const e of g.members.elements ?? []) held.add(e);
    for (const s of shells) shellsHeld.add(s);
    const base = { groupId: g.id, ...(g.physical.typology ? { typology: g.physical.typology } : {}) };
    const stair = stairGroups.get(g.id);
    if (stair) {
      if (stair.id !== g.id) continue;
      const all = stair.groups.flatMap((id) => { const m = modelStore.model.groups.get(id)?.members; return [...(m?.quads ?? []).map((q) => `q${q}`), ...(m?.plates ?? []).map((p) => `p${p}`)]; });
      const c = stair.circulation;
      const thick = Math.max(0, ...all.map((k) => (k[0] === 'q' ? modelStore.quads : modelStore.plates).get(Number(k.slice(1)))?.thickness ?? 0)), solids = stairSolids(stair.layout, c.width, thick);
      const top = levelNear(c.zTo, levels)?.id;
      out.push({ ref: `g${g.id}`, kind: stair.kind, mark: g.name, levelId: levelAt(c.zFrom), ...(top ? { topLevelId: top } : {}), ...base, concrete: cast(modelStore.quads.get(Number(all[0]?.slice(1)))?.materialId), elements: [], shells: all, solids, ifcIds: [], flights: stair.layout.flights.map((f) => ({ risers: f.kind === 'stairs' ? f.risers ?? 0 : 0, rise: Math.abs(f.zB - f.zA), run: Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) })), way: { path: c.path, width: c.width, waist: thick } });
      continue;
    }
    const kind = g.physical.kind;
    if (kind === 'column' && list.length) {
      const byLevel = new Map<string, Element[]>();
      for (const e of list) { const id = levelAt(heights(e)[0]); byLevel.set(id, [...(byLevel.get(id) ?? []), e]); }
      for (const [id, part] of byLevel) column(part, byLevel.size > 1 ? `g${g.id}@${id}` : `g${g.id}`, g.name, base);
    } else if ((kind === 'beam' || kind === 'brace') && list.length) beam(list, `g${g.id}`, g.name, kind as 'beam' | 'brace', base);
    else if (kind === 'slab') {
      const o = outlines.get(g.id);
      const mat = modelStore.materials.get((g.data as { surface?: { materialId?: number } } | undefined)?.surface?.materialId ?? modelStore.quads.get(g.members.quads?.[0] ?? -1)?.materialId ?? -1);
      const face = (g.data as { surface?: { face?: 'top' | 'bottom' } } | undefined)?.surface?.face;
      const flat = o && shells.every((k) => { const s = k.startsWith('q') ? modelStore.quads.get(Number(k.slice(1))) : modelStore.plates.get(Number(k.slice(1))); return !s || s.nodes.every((n) => Math.abs((modelStore.nodes.get(n)?.z ?? 0) - o.z) < TOL); });
      let solids: Solid[];
      if (o && flat) {
        const top = o.z + o.rise + (face === 'top' ? 0 : face === 'bottom' ? o.thickness : o.thickness / 2);
        solids = prismsOf(netOfFrame(frame, [planOf(o.pts, o.holes)], top - o.thickness, top));
      } else solids = shells.map(shellSolid).filter((s): s is Solid => !!s);
      const z = o?.z ?? Math.max(...solids.flatMap((s) => s.base.map((p) => p[2])), 0);
      out.push({ ref: `g${g.id}`, kind: 'slab', mark: g.name, levelId: levelAt(z), ...base, ...(mat ? { material: mat.name, materialId: mat.id } : {}), concrete: cast(mat?.id), elements: [], shells, solids, ...(o ? { thickness: o.thickness } : {}), ...(o && flat ? { outline: { points: o.pts, holes: o.holes } } : {}), ifcIds: [`s:slab-${g.name}`] });
    } else if (kind === 'wall') {
      const w = wallLine(g.id);
      if (!w) continue;
      const mat = materials.get(w.materialId), top = levelNear(w.z1, levels)?.id;
      const line: WallLine = { id: `g${g.id}`, a: w.a, b: w.b, thickness: w.thickness, z0: w.z0, z1: w.z1 };
      const openings = (g.physical.openings ?? []).map((o, i): OpeningBox => ({ id: `${g.id}-${i}`, typeId: '', kind: o.sill <= 1e-6 ? 'door' : 'window', s0: o.offset, s1: o.offset + o.width, z0: w.z0 + o.sill, z1: w.z0 + o.sill + o.height }));
      wallPieces.push({ ref: `g${g.id}`, kind: 'wall', mark: g.name, levelId: levelAt(w.z0), ...(top ? { topLevelId: top } : {}), ...base, ...(mat ? { material: mat.name, materialId: mat.id } : {}), concrete: cast(mat?.id) && !['masonry', 'infill', 'partition'].includes(g.physical.typology ?? ''), elements: [], shells, solids: [], wall: line, axis: { a: w.a, b: w.b }, openings, thickness: w.thickness, ifcIds: [`w:wall-${g.name}`] });
    } else if (list.length) beam(list, `g${g.id}`, g.name, 'beam', base);
  }


  for (const e of modelStore.elements.values()) {
    if (held.has(e.id) || e.slabRib !== undefined) continue;
    if (isVertical(e)) column([e], `e${e.id}`, e.name || `C${e.id}`, {});
    else beam([e], `e${e.id}`, e.name || `${isLevel(e) ? 'V' : 'D'}${e.id}`, isLevel(e) ? 'beam' : 'brace', {});
  }
  const footprints = wallFootprints(wallPieces.map((p) => p.wall!));
  const framing = out.flatMap((p) => (['column', 'beam', 'slab'].includes(p.kind) ? p.solids.map(asPrism) : [])).filter((q): q is NonNullable<typeof q> => !!q);
  for (const p of wallPieces) {
    const { a, b, z0, z1, thickness: t } = p.wall!, x0 = Math.min(a.x, b.x) - t, x1 = Math.max(a.x, b.x) + t, y0 = Math.min(a.y, b.y) - t, y1 = Math.max(a.y, b.y) + t;
    const near = framing.filter((q) => q.z0 < z1 && q.z1 > z0 && q.polygon.outer.some((v) => v[0] > x0) && q.polygon.outer.some((v) => v[0] < x1) && q.polygon.outer.some((v) => v[1] > y0) && q.polygon.outer.some((v) => v[1] < y1));
    p.solids = prismsOf(withoutPrisms(wallLayers(p.wall!, footprints.get(p.ref) ?? [], p.openings ?? []), near, planDifference));
  }
  out.push(...wallPieces);
  for (const f of modelStore.model.footings.values()) {
    const n = point(f.nodeId);
    if (!n) continue;
    const t = ((f.rotationDeg ?? 0) * Math.PI) / 180, cx = n[0] + (f.eccentricityB ?? 0), cy = n[1] + (f.eccentricityL ?? 0);
    const corner = (i: number, j: number): XY => [cx + (Math.cos(t) * i * f.B - Math.sin(t) * j * f.L) / 2, cy + (Math.sin(t) * i * f.B + Math.cos(t) * j * f.L) / 2];
    out.push({
      ref: `f${f.id}`, kind: 'footing', mark: `Z${f.id}`, concrete: true, levelId: levels[0]?.id ?? '', elements: [], shells: [],
      solids: [prism({ outer: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], holes: [] }, f.foundingElevation, f.foundingElevation + f.thickness)],
      ifcIds: [`f:footing-${f.id}`],
    });
  }
  const concrete = new Set(concreteShells().map((s) => s.key));
  const loose = new Map<string, { kind: 'slab' | 'wall'; keys: string[]; z: number }>();
  for (const [prefix, map] of [['q', modelStore.quads], ['p', modelStore.plates]] as const) for (const s of map.values()) {
    const key = `${prefix}${s.id}`;
    if (shellsHeld.has(key)) continue;
    const pts = s.nodes.map(point).filter((p): p is Vec3 => !!p), zs = pts.map((p) => p[2]);
    if (pts.length < 3) continue;
    const flat = Math.max(...zs) - Math.min(...zs) < TOL;
    const d = unit([pts[1]![0] - pts[0]![0], pts[1]![1] - pts[0]![1], 0]);
    const place = flat ? `slab:${zs[0]!.toFixed(2)}` : `wall:${Math.abs(d[1]).toFixed(2)}:${Math.abs(d[0]).toFixed(2)}:${Math.abs(-d[1] * pts[0]![0] + d[0] * pts[0]![1]).toFixed(2)}:${levelAt(Math.min(...zs))}`;
    const l = loose.get(place) ?? { kind: flat ? 'slab' as const : 'wall' as const, keys: [], z: Math.min(...zs) };
    l.keys.push(key); loose.set(place, l);
  }
  const counts = { slab: 0, wall: 0 };
  for (const [place, l] of loose) {
    const mark = `${l.kind === 'slab' ? 'L' : 'T'}${++counts[l.kind]}`;
    const solids = l.keys.flatMap((k) => { const net = concrete.has(k) ? frame[l.kind].get(k) : undefined; return net ? prismsOf(net.layers) : [shellSolid(k)].filter((s): s is Solid => !!s); });
    out.push({ ref: place, kind: l.kind, mark, levelId: levelAt(l.z), concrete: l.keys.every((k) => concrete.has(k)), elements: [], shells: l.keys, solids, ifcIds: [] });
  }
  return out;
}
