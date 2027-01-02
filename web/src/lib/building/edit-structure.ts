import { modelStore } from '../store/model.svelte';
import { architecture } from '../store/architecture';
import { type ArchOpening, type ArchWall, type OpeningType } from '../engine/architecture/architecture';
import { physicalGroups, setPhysicalThickness } from '../store/physical';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../model/building/draw-on-plan';
import { placeSlabOnPlan } from '../model/building/slab-on-plan';
import { placeWallOnPlan, setWallOpenings } from '../model/building/wall-on-plan';
import { deleteElements, fitBeam, fitEdgeBeams, moveElements, replaceBeam, type Picked } from '../model/building/edit-physical';
import { rectSection } from '../store/rect-section';
import { commitStructure, concreteFor, currentBuilding, levelAbove, newId, tryStructure } from './project';
import { closeOver, dropFeet, openForStairs, stairsOf } from './stairs';
import { directionOf, openingBox, type P2 } from './wall-bodies';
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
  return attempt(() => { const r = placeSlabOnPlan({ corners, level, thickness, materialId, typology: 'solid' }); if (r.groupId !== undefined) openForStairs(r.groupId); return r; });
}

export function removeStructure(elements: readonly BuildingElement[]): number {
  const groups = [...new Set(elements.map((e) => e.piece?.groupId).filter((id): id is number => id !== undefined))].map(groupOf).filter((g): g is Picked => !!g);
  const bars = elements.filter((e) => e.piece && e.piece.groupId === undefined).flatMap((e) => e.piece!.elements);
  if (!groups.length && !bars.length) return 0;
  const shells = elements.filter((e) => e.kind === 'stair' || e.kind === 'ramp').flatMap((e) => e.piece?.shells ?? []), feet = new Set(shells.flatMap((k) => (k[0] === 'q' ? modelStore.quads.get(Number(k.slice(1)))?.nodes ?? [] : [])));
  const closed = stairsOf(groups.map((g) => g.id));
  return commitStructure(() => { const n = deleteElements(groups); if (feet.size) dropFeet(feet); for (const c of closed) closeOver(c); for (const id of bars) if (modelStore.elements.has(id)) modelStore.removeElement(id); return n + bars.length; });
}

export function moveStructure(elements: readonly BuildingElement[], d: P2): number {
  const groups = [...new Set(elements.map((e) => e.piece?.groupId))].map(groupOf).filter((g): g is Picked => !!g && ['column', 'wall', 'beam'].includes(g.physical.kind));
  return groups.length ? commitStructure(() => moveElements(groups, d)) : 0;
}

/** The rectangle a column or a beam is cut to, or a slab's depth: what can be changed here. Other sections are PRO's. */
export function sizeOf(e: BuildingElement): { b: number; h: number } | { thickness: number } | null {
  const p = e.piece;
  if (!p || p.groupId === undefined) return null;
  if (e.kind === 'slab') return p.thickness && p.outline ? { thickness: p.thickness } : null;
  const s = (e.kind === 'column' || e.kind === 'beam') && p.concrete ? modelStore.sections.get(modelStore.elements.get(p.elements[0] ?? -1)?.sectionId ?? -1) : undefined;
  return s && (s.shape === undefined || s.shape === 'rect') && s.b && s.h && Math.abs(s.a - s.b * s.h) < 1e-6 * s.a + 1e-9 ? { b: s.b, h: s.h } : null;
}

/** A column of one storey, a beam or a slab in another size, in its place and with its identity. */
export function resizeStructure(e: BuildingElement, size: { b: number; h: number } | { thickness: number }): StructureProblem | null {
  const g = groupOf(e.piece?.groupId), now = sizeOf(e);
  if (!g || !now) return 'notHere';
  if ('thickness' in size) {
    if (!(size.thickness >= 0.06 && size.thickness <= 1)) return 'size';
    commitStructure(() => { setPhysicalThickness(g.id, size.thickness); fitEdgeBeams(g.id); });
    return null;
  }
  const { b, h } = size;
  if (!(Math.min(b, h) >= 0.1 && Math.max(b, h) <= 3)) return 'size';
  if (e.kind === 'column') { commitStructure(() => { const id = rectSection(b, h); for (const m of e.piece!.elements) modelStore.updateElementSection(m, id); }); return null; }
  return tryStructure(() => { const id = replaceBeam(g, { width: b, height: h, rect: true }); if (id !== null) fitBeam(id); return id; }, (id) => id === null) === null ? 'place' : null;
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
