/**
 * Editing what was drawn on the plan, element by element, as the selection picks it: move, extend
 * or trim a beam's end, set a beam's face on a line, give it the type being drawn, change a
 * column's fixed point, release an end, split and join, copy and delete. A beam is edited by
 * placing it again where it now goes, through `placeBeamOnPlan`, so it frames into what it meets
 * as a drawn one does, and keeps its name, section, material and typology.
 */
import { modelStore, type ModelGroup } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { physicalGroups } from '../../store/physical';
import { deletePlate, plateEntry, setPlateHoles, setPlateProperties, setPlateRise } from '../../store/physical-plates';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { placeBeamOnPlan, type P2 } from './draw-on-plan';
import { framingAt, placeSlabOnPlan, slabOutlineOnPlan } from './slab-on-plan';
import { deleteCirculation, isCirculation } from './circulation-on-plan';
import { slabOutlines, type SlabOutline } from './slab-outlines';
import { insidePolygon, panelAround } from './slab-panels';
import { seatSlabSystem, DEFAULT_RIBS, type Ribs } from './slab-systems';
import { spanAngleOf, type SpanDir } from './slab-span';
import type { Level } from '../grid';

export type Picked = ModelGroup & { physical: PhysicalData };

/** The physical elements the selection takes a piece of: a bar, a shell or the slab itself. */
export function selectedPhysical(): Picked[] {
  const els = uiStore.selectedElements, shells = uiStore.selectedShells, plates = uiStore.selectedPlates;
  return physicalGroups().filter((g) => plates.has(g.id)
    || (g.members.elements ?? []).some((id) => els.has(id))
    || (g.members.quads ?? []).some((q) => shells.has(`q${q}`))
    || (g.members.plates ?? []).some((p) => shells.has(`p${p}`)));
}

const levels = (): Level[] => [...(modelStore.grid?.levels ?? [])];
const levelOf = (id?: string): Level | undefined => levels().find((l) => l.id === id);

export interface BeamShape {
  a: P2; b: P2; z: number; width: number; height: number; axisZ: number;
  sectionId: number; materialId: number; level: Level; typology?: string;
  /** Whether each end is released in bending. */
  released: [boolean, boolean];
}

/** Where a beam's bars put it: its axis from end to end, offsets included, and what it is made of. */
export function beamShape(g: Picked): BeamShape | null {
  const bars = (g.members.elements ?? []).map((id) => modelStore.elements.get(id)).filter((e): e is NonNullable<typeof e> => !!e);
  const level = levelOf(g.physical.levelTo ?? g.physical.levelFrom);
  if (!bars.length || !level) return null;
  type End = { p: P2; z: number; bar: number; end: 'start' | 'end' };
  const ends: End[] = [];
  for (const e of bars) {
    const off = (e as { offset?: { i: { x: number; y: number; z: number }; j: { x: number; y: number; z: number } } }).offset;
    const ni = modelStore.nodes.get(e.nodeI), nj = modelStore.nodes.get(e.nodeJ);
    if (!ni || !nj) return null;
    ends.push({ p: { x: ni.x + (off?.i.x ?? 0), y: ni.y + (off?.i.y ?? 0) }, z: off?.i.z ?? 0, bar: e.id, end: 'start' });
    ends.push({ p: { x: nj.x + (off?.j.x ?? 0), y: nj.y + (off?.j.y ?? 0) }, z: off?.j.z ?? 0, bar: e.id, end: 'end' });
  }
  let best: [End, End] = [ends[0]!, ends[1]!], far = -1;
  for (const p of ends) for (const q of ends) { const d = Math.hypot(q.p.x - p.p.x, q.p.y - p.p.y); if (d > far) { far = d; best = [p, q]; } }
  const s = modelStore.sections.get(bars[0]!.sectionId);
  const rel = (x: End) => { const e = modelStore.elements.get(x.bar) as { releaseI?: { my?: boolean; mz?: boolean }; releaseJ?: { my?: boolean; mz?: boolean } } | undefined; const r = x.end === 'start' ? e?.releaseI : e?.releaseJ; return !!(r?.my || r?.mz); };
  return {
    a: best[0].p, b: best[1].p, z: level.z, width: s?.b ?? 0.2, height: s?.h ?? 0.5, axisZ: best[0].z,
    sectionId: bars[0]!.sectionId, materialId: bars[0]!.materialId, level, ...(g.physical.typology ? { typology: g.physical.typology } : {}),
    released: [rel(best[0]), rel(best[1])],
  };
}

/** The bar and end of a beam at one of its two ends, to release it. */
function beamEndBar(g: Picked, which: 0 | 1): { bar: number; end: 'start' | 'end' } | null {
  const sh = beamShape(g);
  if (!sh) return null;
  const target = which === 0 ? sh.a : sh.b;
  let out: { bar: number; end: 'start' | 'end' } | null = null, dmin = Infinity;
  for (const id of g.members.elements ?? []) {
    const e = modelStore.elements.get(id);
    if (!e) continue;
    for (const [n, end] of [[e.nodeI, 'start'], [e.nodeJ, 'end']] as const) {
      const p = modelStore.nodes.get(n);
      if (!p) continue;
      const d = Math.hypot(p.x - target.x, p.y - target.y);
      if (d < dmin) { dmin = d; out = { bar: id, end }; }
    }
  }
  return out;
}

/** Remove an element's bars, shells and the nodes only it used; supports and other members keep theirs. */
function removeMembers(g: ModelGroup) {
  if (plateEntry(g.id)) { deletePlate(g.id); return; }
  if (isCirculation(g)) { deleteCirculation(g.id); return; }
  const nodes = new Set<number>();
  for (const id of g.members.elements ?? []) { const e = modelStore.elements.get(id); if (e) { nodes.add(e.nodeI); nodes.add(e.nodeJ); } }
  for (const id of g.members.quads ?? []) for (const n of modelStore.quads.get(id)?.nodes ?? []) nodes.add(n);
  for (const id of g.members.nodes ?? []) nodes.add(id);
  modelStore.removeGroup(g.id);
  for (const id of g.members.elements ?? []) if (modelStore.elements.has(id)) modelStore.removeElement(id);
  for (const id of g.members.quads ?? []) if (modelStore.quads.has(id)) modelStore.removeQuad(id);
  for (const id of g.members.plates ?? []) if (modelStore.plates.has(id)) modelStore.removePlate(id);
  const used = new Set<number>();
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
  for (const p of modelStore.plates.values()) for (const n of p.nodes) used.add(n);
  for (const s of modelStore.supports.values()) used.add(s.nodeId);
  for (const x of modelStore.model.groups.values()) if (x.kind === PHYSICAL_GROUP_KIND) for (const n of x.members.nodes ?? []) used.add(n);
  for (const n of nodes) if (!used.has(n) && modelStore.nodes.has(n)) modelStore.removeNode(n);
}

export interface BeamChange {
  a?: P2; b?: P2; typology?: string; height?: number; axisZ?: number; sectionId?: number; materialId?: number; width?: number;
  /** Cut to the width × depth rectangle rather than keeping its section. */
  rect?: boolean;
}

/** Place a beam again with its ends, type or depth changed; it keeps its name and its released ends. */
export function replaceBeam(g: Picked, c: BeamChange): number | null {
  const sh = beamShape(g);
  if (!sh) return null;
  let out: number | null = null;
  const before = modelStore.snapshot();
  modelStore.batch(() => {
    removeMembers(g);
    const typology = c.typology ?? sh.typology;
    const r = placeBeamOnPlan({
      a: c.a ?? sh.a, b: c.b ?? sh.b, width: c.width ?? sh.width, height: c.height ?? sh.height, level: sh.level,
      materialId: c.materialId ?? sh.materialId, axisZ: c.axisZ ?? sh.axisZ, ...(typology ? { typology } : {}),
      ...(c.rect && c.sectionId === undefined ? {} : { sectionId: c.sectionId ?? sh.sectionId }),
    });
    if (r.groupId === undefined) { modelStore.restore(before); return; }
    modelStore.renameGroup(r.groupId, g.name);
    const placed = modelStore.model.groups.get(r.groupId)! as Picked;
    const extra: Partial<PhysicalData> = {};
    if (g.physical.tendon && typology === 'postTensioned') extra.tendon = g.physical.tendon;
    if (Object.keys(extra).length) modelStore.setGroupData(r.groupId, { ...(placed.data ?? {}), ...extra } as Record<string, unknown>);
    const p = { ...placed, physical: { ...(placed.data as unknown as PhysicalData) } } as Picked;
    sh.released.forEach((on, k) => { if (on) setEndReleased(p, k as 0 | 1, true); });
    out = r.groupId;
  });
  return out;
}

const add = (p: P2, q: P2): P2 => ({ x: p.x + q.x, y: p.y + q.y });

/** Move columns and beams by `d`: a column with its nodes (what frames into it follows), a beam placed again. */
export function moveElements(list: readonly Picked[], d: P2): number {
  let n = 0;
  modelStore.batch(() => {
    const moved = new Set<number>();
    for (const g of list.filter((x) => x.physical.kind === 'column' || x.physical.kind === 'wall')) {
      const nodes = new Set<number>();
      for (const id of g.members.elements ?? []) { const e = modelStore.elements.get(id); if (e) { nodes.add(e.nodeI); nodes.add(e.nodeJ); } }
      for (const id of g.members.quads ?? []) for (const k of modelStore.quads.get(id)?.nodes ?? []) nodes.add(k);
      for (const id of nodes) { if (moved.has(id)) continue; const p = modelStore.nodes.get(id); if (p) { modelStore.updateNode(id, p.x + d.x, p.y + d.y, p.z); moved.add(id); } }
      n++;
    }
    for (const g of list.filter((x) => x.physical.kind === 'beam')) {
      const fresh = modelStore.model.groups.get(g.id);
      const sh = fresh ? beamShape({ ...fresh, physical: g.physical }) : null;
      if (sh && replaceBeam({ ...fresh!, physical: g.physical }, { a: add(sh.a, d), b: add(sh.b, d) }) !== null) n++;
    }
  });
  return n;
}

/** Carry the beam's end nearer `p` to `p`'s foot on its line: longer or shorter, same direction. */
export function extendBeamTo(g: Picked, p: P2): number | null {
  const sh = beamShape(g);
  if (!sh) return null;
  const L = Math.hypot(sh.b.x - sh.a.x, sh.b.y - sh.a.y);
  if (L < 1e-9) return null;
  const u = { x: (sh.b.x - sh.a.x) / L, y: (sh.b.y - sh.a.y) / L };
  const t = (p.x - sh.a.x) * u.x + (p.y - sh.a.y) * u.y;
  const foot = { x: sh.a.x + u.x * t, y: sh.a.y + u.y * t };
  const nearA = Math.hypot(foot.x - sh.a.x, foot.y - sh.a.y) < Math.hypot(foot.x - sh.b.x, foot.y - sh.b.y);
  return replaceBeam(g, nearA ? { a: foot } : { b: foot });
}

/** Shift a beam across its line so its face nearer `p` passes through `p`; its width stays. */
export function alignBeamFace(g: Picked, p: P2): number | null {
  const sh = beamShape(g);
  if (!sh) return null;
  const L = Math.hypot(sh.b.x - sh.a.x, sh.b.y - sh.a.y);
  if (L < 1e-9) return null;
  const n = { x: -(sh.b.y - sh.a.y) / L, y: (sh.b.x - sh.a.x) / L };
  const d = (p.x - sh.a.x) * n.x + (p.y - sh.a.y) * n.y;
  const shift = d - Math.sign(d || 1) * sh.width / 2;
  if (Math.abs(shift) < 1e-6) return g.id;
  const v = { x: n.x * shift, y: n.y * shift };
  return replaceBeam(g, { a: add(sh.a, v), b: add(sh.b, v) });
}

/** Release (or fix again) a beam's end in bending: both moments, torsion still carried. */
export function setEndReleased(g: Picked, which: 0 | 1, on: boolean): boolean {
  const at = beamEndBar(g, which);
  if (!at) return false;
  const e = modelStore.elements.get(at.bar) as { releaseI?: { my?: boolean; mz?: boolean }; releaseJ?: { my?: boolean; mz?: boolean } } | undefined;
  const r = at.end === 'start' ? e?.releaseI : e?.releaseJ;
  if (!!(r?.my || r?.mz) !== on) modelStore.toggleHinge3D(at.bar, at.end);
  return true;
}

/** The released ends of the beams, in plan, for their symbol. */
export function releasedEnds(): Array<P2 & { z: number; toward: P2 }> {
  const out: Array<P2 & { z: number; toward: P2 }> = [];
  for (const g of physicalGroups()) {
    if (g.physical.kind !== 'beam') continue;
    const sh = beamShape(g);
    if (!sh) continue;
    if (sh.released[0]) out.push({ ...sh.a, z: sh.z, toward: sh.b });
    if (sh.released[1]) out.push({ ...sh.b, z: sh.z, toward: sh.a });
  }
  return out;
}

/** Split a beam in two at `p`'s foot on it: two beams, the second named next. */
export function splitBeamAt(g: Picked, p: P2): [number, number] | null {
  const sh = beamShape(g);
  if (!sh) return null;
  const L = Math.hypot(sh.b.x - sh.a.x, sh.b.y - sh.a.y);
  const u = { x: (sh.b.x - sh.a.x) / L, y: (sh.b.y - sh.a.y) / L };
  const t = (p.x - sh.a.x) * u.x + (p.y - sh.a.y) * u.y;
  if (t < 0.05 || t > L - 0.05) return null;
  const m = { x: sh.a.x + u.x * t, y: sh.a.y + u.y * t };
  let out: [number, number] | null = null;
  modelStore.batch(() => {
    const first = replaceBeam(g, { b: m });
    if (first === null) return;
    const r = placeBeamOnPlan({ a: m, b: sh.b, width: sh.width, height: sh.height, level: sh.level, materialId: sh.materialId, sectionId: sh.sectionId, axisZ: sh.axisZ, ...(sh.typology ? { typology: sh.typology } : {}) });
    if (r.groupId === undefined) return;
    out = [first, r.groupId];
  });
  return out;
}

/** Join two or more beams in line, end to end, into the first: one beam from end to end. */
export function joinBeams(list: readonly Picked[]): number | null {
  const beams = list.filter((g) => g.physical.kind === 'beam');
  if (beams.length < 2) return null;
  const shapes = beams.map(beamShape);
  if (shapes.some((s) => !s)) return null;
  const s0 = shapes[0]!;
  const L = Math.hypot(s0.b.x - s0.a.x, s0.b.y - s0.a.y);
  const u = { x: (s0.b.x - s0.a.x) / L, y: (s0.b.y - s0.a.y) / L };
  const across = (p: P2) => Math.abs((p.x - s0.a.x) * -u.y + (p.y - s0.a.y) * u.x);
  if (shapes.some((s) => across(s!.a) > 0.02 || across(s!.b) > 0.02 || Math.abs(s!.z - s0.z) > 1e-6)) return null;
  const ts = shapes.flatMap((s) => [s!.a, s!.b]).map((p) => (p.x - s0.a.x) * u.x + (p.y - s0.a.y) * u.y);
  const lo = Math.min(...ts), hi = Math.max(...ts);
  let out: number | null = null;
  modelStore.batch(() => {
    for (const g of beams.slice(1)) { const fresh = modelStore.model.groups.get(g.id); if (fresh) removeMembers(fresh); }
    const fresh = modelStore.model.groups.get(beams[0]!.id);
    if (!fresh) return;
    out = replaceBeam({ ...fresh, physical: beams[0]!.physical }, { a: { x: s0.a.x + u.x * lo, y: s0.a.y + u.y * lo }, b: { x: s0.a.x + u.x * hi, y: s0.a.y + u.y * hi } });
  });
  return out;
}

/** Copy beams by `d`: each placed again there, named next, framing into what it meets there. */
export function copyBeams(list: readonly Picked[], d: P2): number {
  let n = 0;
  modelStore.batch(() => {
    for (const g of list.filter((x) => x.physical.kind === 'beam')) {
      const sh = beamShape(g);
      if (!sh) continue;
      const r = placeBeamOnPlan({ a: add(sh.a, d), b: add(sh.b, d), width: sh.width, height: sh.height, level: sh.level, materialId: sh.materialId, sectionId: sh.sectionId, axisZ: sh.axisZ, ...(sh.typology ? { typology: sh.typology } : {}) });
      if (r.groupId !== undefined) n++;
    }
  });
  return n;
}

/** The slabs that have a side along the beam: the two a beam between panels parts. */
export function slabsAlong(g: Picked): number[] {
  const sh = beamShape(g);
  return sh ? slabsAlongLine(sh.a, sh.b, sh.width, sh.z).map((o) => o.id) : [];
}

/** The slabs at `z` with a side along the line from `a` to `b`, within half of `width`. */
export function slabsAlongLine(a: P2, b: P2, width: number, z: number): SlabOutline[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 1e-9) return [];
  const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  const off = (p: P2) => Math.abs((p.x - a.x) * -u.y + (p.y - a.y) * u.x);
  const t = (p: P2) => (p.x - a.x) * u.x + (p.y - a.y) * u.y;
  const tol = width / 2 + 0.02;
  return slabOutlines().filter((o) => {
    if (Math.abs(o.z - z) > 1e-6) return false;
    return o.pts.some((p, k) => {
      const q = o.pts[(k + 1) % o.pts.length]!;
      const [t0, t1] = [t(p), t(q)].sort((x, y) => x - y);
      return off(p) < tol && off(q) < tol && Math.min(t1!, L) - Math.max(t0!, 0) > 0.1;
    });
  });
}

/**
 * Where a beam of this typology sits against the slabs along it, from their faces: a dropped or
 * edge beam's top on their top, an inverted one's bottom on their lowest face, one below the slab
 * (or of steel or timber) its top there, a flat one as deep as they are. Null with no slab along,
 * or for a typology that does not follow the slab.
 */
export function beamFitOnSlabs(typology: string | undefined, height: number, sides: readonly SlabOutline[]): { height: number; axisZ: number } | null {
  if (!sides.length) return null;
  const top = Math.max(...sides.map((s) => s.rise));
  const bottom = Math.min(...sides.map((s) => s.rise - s.depth));
  const ty = typology ?? 'dropped';
  if (ty === 'flat') return { height: top - bottom, axisZ: (top + bottom) / 2 };
  if (ty === 'inverted') return { height, axisZ: bottom + height / 2 };
  if (ty === 'below' || ty === 'steel' || ty === 'timber') return { height, axisZ: bottom - height / 2 };
  if (ty === 'dropped' || ty === 'edge' || ty === 'postTensioned') return { height, axisZ: top - height / 2 };
  return null;
}

/** Fit the beam to the slabs along it (`beamFitOnSlabs`); the new group's id when it moved, else null. */
export function fitBeam(id: number): number | null {
  const g = physicalGroups().find((x) => x.id === id);
  if (!g || g.physical.kind !== 'beam') return null;
  const sh = beamShape(g);
  if (!sh) return null;
  const ty = g.physical.typology ?? 'dropped';
  const next = beamFitOnSlabs(ty, sh.height, slabsAlongLine(sh.a, sh.b, sh.width, sh.z));
  if (!next || (Math.abs(next.axisZ - sh.axisZ) < 1e-6 && Math.abs(next.height - sh.height) < 1e-6)) return null;
  return replaceBeam(g, ty === 'flat' ? { ...next, rect: true, width: sh.width } : { axisZ: next.axisZ });
}

/** What a slab is placed with, to place it again over another outline as it was. */
interface SlabAsWas {
  level: Level; name: string; thickness: number; materialId: number; typology?: string; rise: number;
  ribs?: Ribs & { direction?: 'x' | 'y' }; precast?: { depth: number; deck?: string; width?: number }; angle: number; subgrade?: number;
  holes: P2[][];
}

function slabAsWas(id: number): SlabAsWas | null {
  const o = slabOutlines().find((x) => x.id === id), g = modelStore.model.groups.get(id);
  const level = o ? modelStore.grid?.levels.find((l) => Math.abs(l.z - o.z) < 1e-6) : undefined;
  if (!o || !g || !level) return null;
  const physical = (g.data ?? {}) as unknown as PhysicalData & { ribs?: Ribs & { direction?: 'x' | 'y' }; surface?: { materialId?: number }; precast?: { depth: number; deck?: string; width?: number }; subgrade?: number };
  const firstShell = (g.members.quads ?? [])[0];
  const materialId = physical.surface?.materialId ?? (firstShell !== undefined ? modelStore.quads.get(firstShell)?.materialId : undefined) ?? 1;
  const holes: P2[][] = [];
  const e = plateEntry(id);
  if (e) {
    const all = e.group.members.nodes ?? [];
    let at = e.surface.loops[0] ?? 0;
    for (const n of e.surface.loops.slice(1)) { holes.push(all.slice(at, at + n).map((k) => { const p = modelStore.nodes.get(k)!; return { x: p.x, y: p.y }; })); at += n; }
  }
  return {
    level, name: o.name, thickness: o.thickness || 0.15, materialId, rise: o.rise, holes,
    ...(o.typology ? { typology: o.typology } : {}), ...(physical.ribs ? { ribs: physical.ribs } : {}),
    ...(physical.precast ? { precast: { depth: physical.precast.depth, ...(physical.precast.deck ? { deck: physical.precast.deck } : {}), ...(physical.precast.width ? { width: physical.precast.width } : {}) } } : {}),
    angle: spanAngleOf(g.data) ?? 0, ...(physical.subgrade ? { subgrade: physical.subgrade } : {}),
  };
}

/** Place a slab as it was over `corners`: its sides fitted to what carries them, its type seated again, its holes that still fit. The new group's id. */
function placeAsWas(w: SlabAsWas, corners: P2[]): number | null {
  const r = placeSlabOnPlan({ corners, level: w.level, thickness: w.thickness, materialId: w.materialId, ...(w.typology ? { typology: w.typology } : {}), ...(w.rise ? { rise: w.rise } : {}) });
  if (r.groupId === undefined) return null;
  modelStore.renameGroup(r.groupId, w.name);
  const now = modelStore.model.groups.get(r.groupId)!;
  modelStore.setGroupData(r.groupId, { ...(now.data ?? {}), ...(w.precast ? { precast: w.precast } : {}), ...(w.subgrade ? { subgrade: w.subgrade } : {}) });
  seatSlabSystem(r.groupId, w.typology, w.ribs ?? DEFAULT_RIBS, w.angle);
  const outline = slabOutlines().find((o) => o.id === r.groupId)?.pts ?? corners;
  const kept = w.holes.filter((h) => h.every((p) => insidePolygon(p, outline)));
  if (kept.length) {
    const ids = kept.map((h) => h.map((p) => modelStore.addNode(p.x, p.y, w.level.z)));
    if (setPlateHoles(r.groupId, ids)) for (const id of ids.flat()) modelStore.removeNode(id);
  }
  fitEdgeBeams(r.groupId);
  return r.groupId;
}

/**
 * Place a slab again over a new outline, as it was: a corner moved, or the same outline with its
 * sides fitted again to the beams drawn under them since. One undo step; null when the outline is
 * refused, the slab left as it was.
 */
export function replaceSlab(id: number, corners: P2[]): number | null {
  const w = slabAsWas(id);
  const g = modelStore.model.groups.get(id);
  if (!w || !g) return null;
  const pre = slabOutlineOnPlan({ corners, level: w.level, thickness: w.thickness });
  if ('refused' in pre) return null;
  let out: number | null = null;
  modelStore.batch(() => {
    removeMembers(g);
    out = placeAsWas(w, corners);
  });
  return out;
}

/**
 * Rest a slab's side on the beam or wall that runs nearest it and along it, within `reach`: the side
 * goes onto the support's line, its corners sliding along the sides next to it. `a` and `b` are the
 * side's ends, corners of the outline. The new slab's id, or null when nothing runs near it.
 */
export function restSideOn(id: number, a: P2, b: P2, reach = 1.5): number | null {
  const o = slabOutlines().find((x) => x.id === id);
  if (!o) return null;
  const n = o.pts.length;
  const ia = o.pts.findIndex((p) => Math.hypot(p.x - a.x, p.y - a.y) < 1e-6), ib = o.pts.findIndex((p) => Math.hypot(p.x - b.x, p.y - b.y) < 1e-6);
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (ia < 0 || ib < 0 || L < 1e-6) return null;
  const t = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const at = framingAt(o.z, id);
  const lines = [...at.beams.map((bm) => ({ a: bm.a, b: bm.b, A: bm.A, B: bm.B })), ...at.walls.map((w) => ({ a: w.A, b: w.B, A: w.A, B: w.B }))];
  let best: { a: P2; b: P2; d: number } | null = null;
  for (const l of lines) {
    const M = Math.hypot(l.B.x - l.A.x, l.B.y - l.A.y);
    if (M < 1e-6) continue;
    const u = { x: (l.B.x - l.A.x) / M, y: (l.B.y - l.A.y) / M };
    if (Math.abs(t.x * u.y - t.y * u.x) > Math.sin((5 * Math.PI) / 180)) continue;
    const d = Math.abs((mid.x - l.a.x) * u.y - (mid.y - l.a.y) * u.x);
    const s = (p: P2) => (p.x - a.x) * t.x + (p.y - a.y) * t.y;
    const overlap = Math.min(L, Math.max(s(l.A), s(l.B))) - Math.max(0, Math.min(s(l.A), s(l.B)));
    if (d > reach || overlap < Math.min(0.3, L / 2)) continue;
    if (!best || d < best.d) best = { a: l.a, b: l.b, d };
  }
  if (!best || best.d < 1e-6) return null;
  const line = { a: best.a, b: best.b };
  const prev = { a: o.pts[(ia + n - 1) % n]!, b: a }, next = { a: b, b: o.pts[(ib + 1) % n]! };
  const foot = (p: P2) => { const M = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y), u = { x: (line.b.x - line.a.x) / M, y: (line.b.y - line.a.y) / M }, s = (p.x - line.a.x) * u.x + (p.y - line.a.y) * u.y; return { x: line.a.x + u.x * s, y: line.a.y + u.y * s }; };
  const pts = o.pts.map((p) => ({ ...p }));
  for (let k = ia; ; k = (k + 1) % n) { pts[k] = foot(pts[k]!); if (k === ib) break; }
  pts[ia] = meetLines(prev, line) ?? pts[ia]!;
  pts[ib] = meetLines(next, line) ?? pts[ib]!;
  return replaceSlab(id, pts);
}

function meetLines(p: { a: P2; b: P2 }, q: { a: P2; b: P2 }): P2 | null {
  const r = { x: p.b.x - p.a.x, y: p.b.y - p.a.y }, s = { x: q.b.x - q.a.x, y: q.b.y - q.a.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-12) return null;
  const k = ((q.a.x - p.a.x) * s.y - (q.a.y - p.a.y) * s.x) / den;
  return { x: p.a.x + r.x * k, y: p.a.y + r.y * k };
}

/** Close a slab's holes: its outline stays, the holes' corners go. One undo step; false when the slab has none or is not a plate. */
export function removeSlabHoles(id: number): boolean {
  const e = plateEntry(id);
  if (!e || e.surface.loops.length < 2) return false;
  const corners = (e.group.members.nodes ?? []).slice(e.surface.loops[0] ?? 0, (e.surface.loops as number[]).reduce((a, b) => a + b, 0));
  let ok = false;
  modelStore.batch(() => {
    if (setPlateHoles(id, [])) return;
    const used = new Set<number>();
    for (const el of modelStore.elements.values()) { used.add(el.nodeI); used.add(el.nodeJ); }
    for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
    for (const q of modelStore.plates.values()) for (const n of q.nodes) used.add(n);
    for (const g of modelStore.model.groups.values()) for (const n of g.members.nodes ?? []) used.add(n);
    for (const n of corners) if (!used.has(n)) modelStore.removeNode(n);
    ok = true;
  });
  return ok;
}

/**
 * Delete the elements. A beam between two slabs takes them with it, and the panel it leaves is
 * slabbed again as the slab `keep` was: its thickness, type, rise and name.
 */
export function deleteElements(list: readonly Picked[], keep?: number): number {
  let n = 0;
  modelStore.batch(() => {
    for (const g of list) {
      const fresh = modelStore.model.groups.get(g.id);
      if (!fresh) continue;
      const pair = g.physical.kind === 'beam' ? slabsAlong(g) : [];
      const shape = g.physical.kind === 'beam' ? beamShape(g) : null;
      const mid = shape ? { p: { x: (shape.a.x + shape.b.x) / 2, y: (shape.a.y + shape.b.y) / 2 }, level: shape.level } : null;
      const kept = keep !== undefined && pair.includes(keep) ? slabAsWas(keep) : null;
      removeMembers(fresh);
      n++;
      if (!kept || pair.length < 2 || !mid) continue;
      for (const id of pair) { const s = modelStore.model.groups.get(id); if (s) removeMembers(s); }
      const outline = panelAround(mid.p, mid.level.z);
      if (outline) placeAsWas({ ...kept, holes: [] }, outline);
    }
  });
  return n;
}

/** Give the elements the type being drawn: beams their typology and depth (or profile), slabs their thickness, type and rise. */
export function assignType(list: readonly Picked[], beam: BeamChange | null, slab: { thickness: number; typology: string; ribs: Ribs; direction: SpanDir; materialId: number; rise?: number; deck?: string; subgrade?: number; plankWidth?: number } | null): number {
  let n = 0;
  modelStore.batch(() => {
    for (const g of list) {
      const fresh = modelStore.model.groups.get(g.id);
      if (!fresh) continue;
      if (g.physical.kind === 'beam' && beam) {
        const id = replaceBeam({ ...fresh, physical: g.physical }, beam);
        if (id !== null) { fitBeam(id); n++; }
      }
      if (g.physical.kind === 'slab' && slab) {
        if (plateEntry(g.id)) setPlateProperties(g.id, { thickness: slab.thickness, materialId: slab.materialId });
        else for (const q of fresh.members.quads ?? []) modelStore.updateQuad(q, { thickness: slab.thickness, materialId: slab.materialId });
        const now = modelStore.model.groups.get(g.id)!;
        const precast = slab.typology === 'hollowCore' || slab.typology === 'composite' ? { precast: { depth: slab.thickness, ...(slab.deck ? { deck: slab.deck } : {}), ...(slab.typology === 'hollowCore' && slab.plankWidth ? { width: slab.plankWidth } : {}), ...((now.data as { precast?: { loadId?: number } } | undefined)?.precast?.loadId !== undefined ? { loadId: (now.data as { precast: { loadId: number } }).precast.loadId } : {}) } } : {};
        modelStore.setGroupData(g.id, { ...(now.data ?? {}), typology: slab.typology, ...precast, ...(slab.typology === 'onGrade' && slab.subgrade ? { subgrade: slab.subgrade } : {}) });
        seatSlabSystem(g.id, slab.typology, slab.ribs, slab.direction);
        if (slab.rise !== undefined) setPlateRise(g.id, slab.rise);
        fitEdgeBeams(g.id);
        n++;
      }
    }
  });
  return n;
}

/** Change the columns' fixed point: where they stay when their section changes up the building. */
export function setFixedPoint(list: readonly Picked[], fp: [number, number]): number {
  let n = 0;
  modelStore.batch(() => {
    for (const g of list.filter((x) => x.physical.kind === 'column')) {
      const now = modelStore.model.groups.get(g.id);
      if (!now) continue;
      modelStore.setGroupData(g.id, { ...(now.data ?? {}), fixedPoint: [...fp] });
      n++;
    }
  });
  return n;
}

/**
 * The beams along a slab fitted to it and to the slab across them (`beamFitOnSlabs`), as CYPECAD
 * fits the beam at a step: a dropped beam keeps its top flush with the higher slab, a flat one grows
 * to cover the step and the ribs. Returns how many beams moved; one undo step.
 */
export function fitEdgeBeams(slabId: number): number {
  let n = 0;
  modelStore.batch(() => {
    for (const g of physicalGroups()) if (g.physical.kind === 'beam' && slabsAlong(g).includes(slabId) && fitBeam(g.id) !== null) n++;
  });
  return n;
}

/**
 * Select what an edit left: of the groups given, only the physical elements (not the loads or
 * systems an edit may have made): their bars, a drawn slab as its whole plate, and a slab placed
 * one shell per panel as its shells.
 */
export function selectPhysical(ids: readonly number[], add = false): void {
  const els = new Set<number>(add ? uiStore.selectedElements : []), plates: number[] = [], shells = new Set<string>(add ? uiStore.selectedShells : []);
  const kept = add ? [...uiStore.selectedPlates] : [];
  for (const id of ids) {
    const g = modelStore.model.groups.get(id);
    if (!g || g.kind !== PHYSICAL_GROUP_KIND) continue;
    for (const e of g.members.elements ?? []) els.add(e);
    // A stair is picked whole, as a plate is, and so is anything with nothing of its own to light: a stair put on its supports as loads, a wall carried as a load.
    if (plateEntry(id) || isCirculation(g) || (!(g.members.elements ?? []).length && !(g.members.quads ?? []).length && !(g.members.plates ?? []).length)) plates.push(id);
    else for (const q of g.members.quads ?? []) shells.add(`q${q}`);
  }
  uiStore.setSelection(new Set(add ? uiStore.selectedNodes : []), els, true, shells);
  if (kept.length || plates.length) uiStore.selectPlates([...kept, ...plates], true);
}
