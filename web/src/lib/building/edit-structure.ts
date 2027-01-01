import { modelStore } from '../store/model.svelte';
import { architecture } from '../store/architecture';
import { constructionProps, type ArchOpening, type ArchWall, type Construction, type OpeningType } from '../engine/architecture/architecture';
import { physicalGroups } from '../store/physical';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../model/building/draw-on-plan';
import { placeSlabOnPlan } from '../model/building/slab-on-plan';
import { placeWallOnPlan, setWallOpenings } from '../model/building/wall-on-plan';
import { deleteElements, moveElements, type Picked } from '../model/building/edit-physical';
import { beamCover, dropUnusedNodes, loadOnBeam, placeCirculation } from '../model/building/circulation-on-plan';
import { flightCorners3, layoutCirculation, type CirculationIssue, type CirculationSpec } from '../model/building/circulation';
import { placePlanLoad } from '../model/building/load-on-plan';
import { removeFloorLoadDef, removeLoadZone } from '../store/defined-loads';
import { deadCaseId } from '../store/use-zones';
import { independentLoadMark } from '../model/loads/generation-owner';
import { commitStructure, concreteFor, currentBuilding, levelAbove, newId, tryStructure } from './project';
import { directionOf, openingBox, type P2 } from './wall-bodies';
import { planIntersection, planUnion, polygonArea } from '../engine/physical/physical-frame';
import { asPrism } from './solids';
import type { BuildingElement } from './building';
import type { RegisterEntry } from './register';

const MESH = 0.5;
export type StructureProblem = 'material' | 'level' | 'size' | 'shape' | 'opening' | 'place' | 'notHere';

const levels = () => currentBuilding().levels;
const groupOf = (id: number | undefined): Picked | undefined => physicalGroups().find((g) => g.id === id);

function attempt(edit: () => { groupId?: number; refused?: string }): { groupId: number } | { problem: StructureProblem } {
  const r = tryStructure(edit, (x) => x.groupId === undefined);
  if (r.groupId !== undefined) return { groupId: r.groupId };
  return { problem: r.refused === 'levels' ? 'level' : r.refused === 'size' || r.refused === 'length' ? 'size' : r.refused === 'shape' ? 'shape' : 'place' };
}

export function addColumn(p: P2, levelId: string, b: number, h: number, angle = 0, topLevelId?: string): { groupId: number } | { problem: StructureProblem } {
  const materialId = concreteFor('column'), top = topLevelId ?? levelAbove(levelId, levels())?.id;
  if (materialId === null) return { problem: 'material' };
  if (!top) return { problem: 'level' };
  return attempt(() => placeColumnOnPlan({ footprint: footprintAt(p, b, h, angle, [0, 0]), fixedPoint: [0, 0], levels: levels(), levelFrom: levelId, levelTo: top, materialId, typology: 'concrete', fixBase: true }));
}

/** A beam under the level's floor: its top is the level's. */
export function addBeam(a: P2, b: P2, levelId: string, width: number, height: number): { groupId: number } | { problem: StructureProblem } {
  const materialId = concreteFor('beam'), level = levels().find((l) => l.id === levelId);
  if (materialId === null) return { problem: 'material' };
  if (!level) return { problem: 'level' };
  return attempt(() => placeBeamOnPlan({ a, b, width, height, level, materialId, typology: 'dropped', topFlush: true }));
}

export function addSlab(corners: P2[], levelId: string, thickness: number): { groupId: number } | { problem: StructureProblem } {
  const materialId = concreteFor('slab'), level = levels().find((l) => l.id === levelId);
  if (materialId === null) return { problem: 'material' };
  if (!level) return { problem: 'level' };
  return attempt(() => placeSlabOnPlan({ corners, level, thickness, materialId, typology: 'solid' }));
}

export const stairSpec = (path: P2[], levelId: string, width: number): CirculationSpec | null => {
  const from = levels().find((l) => l.id === levelId), to = levelAbove(levelId, levels());
  return from && to && path.length > 1 ? { path, width, zFrom: from.z, zTo: to.z, riserTarget: 0.175, maxSlope: 0.08 } : null;
};
/** A stair up to the next level along its walking line, as PRO builds it: plates that are calculated, with their live load. */
export function addStair(path: P2[], levelId: string, o: { width: number; waist: number; live: number }): { groupId: number; issues: CirculationIssue[]; /** A slab closes the way up. */ covered: boolean } | { problem: StructureProblem } {
  const materialId = concreteFor('slab'), spec = stairSpec(path, levelId, o.width);
  if (materialId === null) return { problem: 'material' };
  if (!spec) return { problem: 'level' };
  if (!(o.width >= 0.5 && o.waist >= 0.08)) return { problem: 'size' };
  const layout = layoutCirculation(spec);
  if (!layout.flights.length || layout.issues.some((i) => i.kind === 'tooShort' || i.kind === 'noRise')) return { problem: 'shape' };
  const r = attempt(() => { const s = placeCirculation(spec, layout, { materialId, waist: o.waist, live: o.live }); if (s.groupId === undefined) return { refused: 'shape' }; restFoot(s.groupId, spec.zFrom); return { groupId: s.groupId }; });
  if ('problem' in r) return r;
  const top = levelAbove(levelId, levels())!.id, steps = layout.flights.map((f) => ({ outer: flightCorners3(f, o.width).map((c): [number, number] => [c.x, c.y]), holes: [] }));
  const slabs = currentBuilding().elements.filter((e) => e.kind === 'slab' && e.levelId === top).flatMap((e) => e.solids.flatMap((s) => { const p = asPrism(s); return p ? [p.polygon] : []; }));
  return { ...r, issues: layout.issues, covered: slabs.length > 0 && planIntersection(planUnion(steps), slabs).reduce((s, p) => s + polygonArea(p), 0) > 0.3 };
}

/** A stair that starts on the lowest level stands on the ground, pinned, as a column does there fixed. */
function restFoot(groupId: number, z: number): void {
  if (Math.abs(z - Math.min(...levels().map((l) => l.z))) > 1e-6) return;
  const held = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
  for (const n of new Set((modelStore.model.groups.get(groupId)?.members.quads ?? []).flatMap((q) => modelStore.quads.get(q)?.nodes ?? []))) if (!held.has(n) && Math.abs((modelStore.nodes.get(n)?.z ?? 0) - z) < 1e-6) modelStore.addSupport(n, 'pinned3d');
}

/** The supports a stair stood on, once nothing else uses their nodes. */
function dropFeet(nodes: ReadonlySet<number>): void {
  const used = new Set([...[...modelStore.elements.values()].flatMap((e) => [e.nodeI, e.nodeJ]), ...[...modelStore.quads.values(), ...modelStore.plates.values()].flatMap((q) => q.nodes)]);
  for (const s of [...modelStore.supports.values()]) if (nodes.has(s.nodeId) && !used.has(s.nodeId)) modelStore.removeSupport(s.id);
  dropUnusedNodes(nodes);
}

export function removeStructure(elements: readonly BuildingElement[]): number {
  const groups = [...new Set(elements.map((e) => e.piece?.groupId).filter((id): id is number => id !== undefined))].map(groupOf).filter((g): g is Picked => !!g);
  const bars = elements.filter((e) => e.piece && e.piece.groupId === undefined).flatMap((e) => e.piece!.elements);
  if (!groups.length && !bars.length) return 0;
  const shells = elements.filter((e) => e.kind === 'stair' || e.kind === 'ramp').flatMap((e) => e.piece?.shells ?? []), feet = new Set(shells.flatMap((k) => (k[0] === 'q' ? modelStore.quads.get(Number(k.slice(1)))?.nodes ?? [] : [])));
  return commitStructure(() => { const n = deleteElements(groups); if (feet.size) dropFeet(feet); for (const id of bars) if (modelStore.elements.has(id)) modelStore.removeElement(id); return n + bars.length; });
}

export function moveStructure(elements: readonly BuildingElement[], d: P2): number {
  const groups = [...new Set(elements.map((e) => e.piece?.groupId))].map(groupOf).filter((g): g is Picked => !!g && ['column', 'wall', 'beam'].includes(g.physical.kind));
  return groups.length ? commitStructure(() => moveElements(groups, d)) : 0;
}

const startsAt = (w: ArchWall): boolean => !(w.a.x > w.b.x + 1e-6 || (Math.abs(w.a.x - w.b.x) <= 1e-6 && w.a.y > w.b.y));

/**
 * A partition made part of the structure: a wall of the calculation model in its place, with its
 * openings, its doors and windows, and the same identity.
 */
export function makeBearing(wallId: string): { uid: string } | { problem: StructureProblem } {
  const a = architecture(), w = a.walls.find((x) => x.id === wallId), b = currentBuilding(), el = b.byUid.get(wallId);
  const materialId = concreteFor('wall'), top = w ? levelAbove(w.levelId, b.levels)?.id : undefined;
  if (!w || !el?.line) return { problem: 'notHere' };
  if (materialId === null) return { problem: 'material' };
  if (!top || (w.topLevelId && w.topLevelId !== top) || w.baseOffset) return { problem: 'level' };
  const forward = startsAt(w), length = directionOf(w).length, types = a.openingTypes ?? [];
  const at = (o: ArchOpening) => (forward ? o.at : length - o.at);
  const hosted = (w.openings ?? []).map((o): ArchOpening => ({ ...o, at: at(o) }));
  const openings = hosted.map((o) => { const x = openingBox({ z0: 0 }, o, types)!; return { offset: x.s0, width: x.s1 - x.s0, sill: x.z0, height: x.z1 - x.z0 }; });
  const placed = tryStructure(() => placeWallOnPlan({ a: w.a, b: w.b, thickness: el.line!.thickness, levels: b.levels, levelFrom: w.levelId, levelTo: top, materialId, meshSize: MESH, typology: 'concrete', fixBase: true, openings }), (r) => r.groups.length !== 1, (r, was) => {
    const entry: RegisterEntry = { uid: w.id, ref: `g${r.groups[0]}`, kind: 'wall', mark: w.name, box: el.box! };
    return { walls: was.walls.filter((x) => x.id !== w.id), register: [...(was.register ?? []).filter((e) => e.uid !== w.id), entry], ...(hosted.length ? { hosted: { ...(was.hosted ?? {}), [w.id]: hosted } } : {}) };
  });
  if (placed.groups.length !== 1) return { problem: placed.refused === 'opening' ? 'opening' : placed.refused === 'levels' ? 'level' : placed.refused === 'size' ? 'size' : 'place' };
  return { uid: w.id };
}

/** A wall of the structure made a partition again, in its place and with the same identity. */
export function makePartition(uid: string, constructionId: string, typeName: (kind: 'door' | 'window', width: number) => string): { uid: string } | { problem: StructureProblem } {
  const b = currentBuilding(), el = b.byUid.get(uid), g = groupOf(el?.piece?.groupId);
  if (!el?.line || el.kind !== 'wall' || !g) return { problem: 'notHere' };
  const line = el.line, types: OpeningType[] = [...(architecture().openingTypes ?? [])];
  const openings = (el.openings ?? []).map((o): ArchOpening => {
    const width = o.s1 - o.s0, height = o.z1 - o.z0, sill = o.z0 - line.z0, at = (o.s0 + o.s1) / 2;
    const had = architecture().hosted?.[uid]?.find((h) => h.id === o.id);
    let type = types.find((t) => t.id === o.typeId) ?? types.find((t) => t.kind === o.kind && Math.abs(t.width - width) < 1e-3 && Math.abs(t.height - height) < 1e-3);
    if (!type) { type = { id: newId('t'), name: typeName(o.kind, width), kind: o.kind, width, height, sill, leaves: width > 1.2 ? 2 : 1, operation: o.kind === 'door' ? 'swing' : 'sliding' }; types.push(type); }
    return had ? { ...had, at } : { id: newId('o'), typeId: type.id, at, ...(Math.abs(sill - type.sill) > 1e-6 ? { sill } : {}) };
  });
  const wall: ArchWall = { id: uid, name: el.mark, levelId: el.levelId, z: line.z0, a: line.a, b: line.b, height: line.z1 - line.z0, constructionId, ...(el.topLevelId ? { topLevelId: el.topLevelId } : {}), ...(openings.length ? { openings } : {}) };
  commitStructure(() => deleteElements([g]), (_n, was) => {
    const { [uid]: _gone, ...hosted } = was.hosted ?? {};
    return { walls: [...was.walls.filter((x) => x.id !== uid), wall], openingTypes: types, hosted, register: (was.register ?? []).filter((e) => e.uid !== uid) };
  });
  return { uid };
}

/** A door or window cut in a wall of the structure, its mesh made again around it. */
export function addBearingOpening(uid: string, typeId: string, at: number): { id: string } | { problem: StructureProblem } {
  const el = currentBuilding().byUid.get(uid), type = (architecture().openingTypes ?? []).find((t) => t.id === typeId), g = el?.piece?.groupId;
  if (!el?.line || g === undefined || !type) return { problem: 'notHere' };
  const now = (groupOf(g)?.physical.openings ?? []).map((o) => ({ ...o }));
  const o: ArchOpening = { id: newId('o'), typeId, at: Math.round(at * 1e3) / 1e3 };
  const made = tryStructure(() => setWallOpenings(g, [...now, { offset: o.at - type.width / 2, width: type.width, sill: type.sill, height: type.height }]), (r) => typeof r !== 'number',
    (_r, was) => ({ hosted: { ...(was.hosted ?? {}), [uid]: [...(was.hosted?.[uid] ?? []), o] } }));
  return typeof made === 'number' ? { id: o.id } : { problem: 'opening' };
}

const MARK = 'bimWeight';
type Marked = { [MARK]?: string };
/** PRO's own mark for the weight of the architecture's walls: either command takes out what the other put on the beams, and a cut of the bar keeps it. */
const ON_BEAMS = independentLoadMark('arch', 'walls');
const isOnBeams = (l: { data: object }) => (l.data as { generatedBy?: string }).generatedBy === ON_BEAMS;

/** The weight of a type, kN per m³ of what is drawn. */
const unitWeight = (c: Construction | undefined): number => { const p = c ? constructionProps(c) : null; return p && p.thickness > 0 ? p.weight / p.thickness : 0; };

export interface SentWeight { uid: string; mark: string; weight: number; on: 'beam' | 'slab' | 'ground' }
export interface WeightReport { sent: SentWeight[]; left: Array<{ uid: string; mark: string; why: 'noWeight' | 'noSupport' }>; total: number }

/**
 * Puts the weight of the architecture on the calculation model's dead case, each element's own
 * volume on the beams or the slab under it, in place of what an earlier call put. What stands on
 * the ground loads nothing; what finds no support is listed, never dropped in silence.
 */
export function sendWeights(caseName: (mark: string) => string): WeightReport | { problem: 'noDeadCase' } {
  const caseId = deadCaseId();
  if (caseId === null) return { problem: 'noDeadCase' };
  const b = currentBuilding(), a = architecture(), out: WeightReport = { sent: [], left: [], total: 0 };
  const ground = Math.min(...b.levels.map((l) => l.z));
  const walls = b.elements.filter((e) => e.source === 'architecture' && ['wall', 'floor', 'ceiling'].includes(e.kind));
  modelStore.batch(() => {
    clearWeights();
    for (const e of walls) {
      const gamma = unitWeight(a.constructions.find((c) => c.id === (e.wall ?? e.floor)!.constructionId)), weight = gamma * e.volume;
      if (!(weight > 0)) { out.left.push({ uid: e.uid, mark: e.mark, why: 'noWeight' }); continue; }
      const level = b.levels.find((l) => l.id === e.levelId), z = e.kind === 'ceiling' ? (levelAbove(e.levelId, b.levels)?.z ?? level!.z) : level!.z;
      if (Math.abs(z - ground) < 1e-6) { out.sent.push({ uid: e.uid, mark: e.mark, weight, on: 'ground' }); continue; }
      const on = e.line ? weighLine(e, weight, z, caseId, caseName(e.mark)) : weighArea(e, weight, z, caseId, caseName(e.mark));
      if (on) { out.sent.push({ uid: e.uid, mark: e.mark, weight, on }); out.total += weight; } else out.left.push({ uid: e.uid, mark: e.mark, why: 'noSupport' });
    }
  });
  return out;
}

function weighLine(e: BuildingElement, weight: number, z: number, caseId: number, name: string): 'beam' | 'slab' | null {
  const line = e.line!, { length } = directionOf(line), edge = { a: line.a, b: line.b };
  if (beamCover(edge, z) >= 1 - 1e-3) {
    const ids = new Set(loadOnBeam(edge, z, [[caseId, weight / length]]));
    modelStore.replaceLoads(modelStore.loads.map((l) => (ids.has(l.data.id) ? ({ ...l, data: { ...l.data, generatedBy: ON_BEAMS } } as typeof l) : l)));
    return 'beam';
  }
  return mark(placePlanLoad({ kind: 'line', points: [line.a, line.b], value: weight / length, caseId, z, width: line.thickness, size: 0 }, name), e.uid);
}

function weighArea(e: BuildingElement, weight: number, z: number, caseId: number, name: string): 'slab' | null {
  const outline = e.floor!.outline, plan = e.solids.map(asPrism).find((p) => !!p);
  if (!plan) return null;
  const area = Math.abs(outline.reduce((s, p, i) => { const q = outline[(i + 1) % outline.length]!; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
  return mark(placePlanLoad({ kind: 'area', points: outline, value: weight / area, caseId, z, width: 0, size: 0 }, name), e.uid);
}

function mark(r: ReturnType<typeof placePlanLoad>, uid: string): 'slab' | null {
  if (r.refused || r.defId === undefined) return null;
  for (const id of [r.zoneId, r.defId]) { const g = id === undefined ? undefined : modelStore.model.groups.get(id); if (g) modelStore.setGroupData(g.id, { ...(g.data ?? {}), [MARK]: uid }); }
  return 'slab';
}

export function clearWeights(): number {
  const defs = [...modelStore.model.groups.values()].filter((g) => (g.data as Marked | undefined)?.[MARK]);
  const loads = modelStore.loads.filter(isOnBeams);
  if (!defs.length && !loads.length) return 0;
  modelStore.batch(() => {
    for (const g of defs) if (g.kind === 'floorLoad') removeFloorLoadDef(g.id);
    for (const g of defs) if (g.kind === 'loadZone') removeLoadZone(g.id);
    if (loads.length) modelStore.replaceLoads(modelStore.loads.filter((l) => !isOnBeams(l)));
  });
  return defs.length + loads.length;
}

