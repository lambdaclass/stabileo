/** Slabs and walls of a model: made, changed and loaded as the app's physical plates, and meshed when the model is kept, so what is stored is what is solved. */
import { modelStore } from '../store/model.svelte';
import { prepareAnalysisModel } from '../store/prepare-analysis-model';
import { platePreparationError } from '../store/solve-slabs';
import { analysisBlockMessage } from '../store/analysis-blocks';
import { addFloorLoadDef, removeFloorLoadDef, syncDefinedLoadsForAnalysis } from '../store/defined-loads';
import { clearPlateMesh, liftableLoads, createPlate, deletePlate, holdPlateSides, physicalPlates, plateEntry, plateLoadDefs, plateShellKeys, setPlateMeshSpec, setPlateProperties, setPlateShellSpec, type PlateEntry } from '../store/physical-plates';
import { footprintOwners } from '../model/building/footprint-link-owners';
import { syncSubgradeSprings } from '../model/building/subgrade';
import { plateArea, plateGeometry, plateLoops, type PlateProblem } from '../model/physical/plate';
import type { FloorLoadDef } from '../model/loads/floor-definitions';
import { looseShells } from './plate-regions';
import { ToolRefusal } from './refusal';
import { checkNewName } from './scope';
import { sig } from './tool';

type Obj = Record<string, any>;
type P3 = [number, number, number];

export const hasPlates = (): boolean => modelStore.quads.size > 0 || modelStore.plates.size > 0 || physicalPlates().length > 0;

export interface PlatePreparationReport { meshed: number; members_cut?: Array<{ member: number; into: number[] }> }

type Segment = { i: P3; j: P3 };
const at = (id: number): P3 => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; };
const segments = () => new Map([...modelStore.elements.values()].map((e) => [e.id, { i: at(e.nodeI), j: at(e.nodeJ) } as Segment]));
const far = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ON_LINE = 1e-6;
const within = (p: P3, s: Segment) => far(s.i, p) + far(p, s.j) - far(s.i, s.j) < ON_LINE;

/** Members a mesh cut to share its nodes, each with the members that stand in its place, in order from its node I. */
function cutMembers(before: Map<number, Segment>): Array<{ member: number; into: number[] }> {
  const now = segments();
  const moved = [...before].filter(([id, s]) => { const n = now.get(id); return !n || far(n.i, s.i) > ON_LINE || far(n.j, s.j) > ON_LINE; });
  if (!moved.length) return [];
  const fresh = [...now].filter(([id, s]) => { const b = before.get(id); return !b || far(b.i, s.i) > ON_LINE || far(b.j, s.j) > ON_LINE; });
  return moved.map(([member, s]) => ({
    member,
    into: fresh.filter(([, n]) => within(n.i, s) && within(n.j, s)).sort((a, b) => far(s.i, a[1].i) - far(s.i, b[1].i)).map(([id]) => id),
  })).filter((x) => x.into.length > 1);
}

/** For a refused solve: elements that came with an imported model may be the cause, and a new mesh of the plate replaces them. */
export function importedMeshHint(): string | null {
  const came = physicalPlates().filter((p) => p.surface.meshed?.original).map((p) => `"${p.name}"`);
  if (!came.length) return null;
  return `If the elements of the plates are the cause, edit_plates with set and mesh_m meshes a plate again in regular ones. These still have the elements they came with: ${came.slice(0, 12).join(', ')}${came.length > 12 ? ` and ${came.length - 12} more` : ''}.`;
}

let last: PlatePreparationReport | null = null;
export function takePreparation(): PlatePreparationReport | null {
  const was = last;
  last = null;
  return was;
}

/** The steps the app's Solve takes before it reads a model with plates; its own preparation then finds nothing to do. */
export function settlePlates(): void {
  last = null;
  if (!hasPlates()) return;
  const before = segments();
  const { plates } = prepareAnalysisModel();
  if (!plates.ok) throw new ToolRefusal(platePreparationError(plates), 'Change the plate\'s outline, openings or mesh_m with edit_plates.');
  const blocked = analysisBlockMessage();
  if (blocked) throw new ToolRefusal(blocked);
  syncDefinedLoadsForAnalysis();
  syncSubgradeSprings();
  const cut = cutMembers(before);
  if (plates.meshed || cut.length) last = { meshed: plates.meshed, ...(cut.length ? { members_cut: cut } : {}) };
}

const PROBLEMS: Record<PlateProblem, string> = {
  needNodes: 'it needs at least three corners, and three for each opening',
  repeatedNode: 'a corner is repeated',
  noArea: 'its corners lie on one line',
  notPlanar: 'its corners are not in one plane: a warped surface is several flat plates',
  selfIntersecting: 'its outline or an opening crosses itself: give the corners in order around it',
  holeOutside: 'an opening is not inside its outline',
  holesOverlap: 'two openings overlap',
};

const HOLDS = { pinned: 'pinned3d', fixed: 'fixed3d', vertical: 'rollerXY' } as const;
export const DEFAULT_MESH_M = 0.5;
const SNAP = 1e-4;

function nodeAt(p: Obj, what: string): number {
  const v = (['x', 'y', 'z'] as const).map((k) => { if (typeof p?.[k] !== 'number' || !Number.isFinite(p[k])) throw new ToolRefusal(`${what}: each corner needs x, y and z, in m.`); return p[k] as number; }) as P3;
  for (const n of modelStore.nodes.values()) if (far([n.x, n.y, n.z ?? 0], v) < SNAP) return n.id;
  return modelStore.addNode(v[0], v[1], v[2]);
}

function loopOf(corners: unknown, nodes: unknown, what: string): number[] {
  if ((corners === undefined) === (nodes === undefined)) throw new ToolRefusal(`${what}: give corners (coordinates) or nodes (ids), in order around it, one of the two.`);
  if (corners !== undefined) return (corners as Obj[]).map((c) => nodeAt(c, what));
  const missing = (nodes as number[]).filter((id) => !modelStore.nodes.has(id));
  if (missing.length) throw new ToolRefusal(`${what}: the model has no node ${missing.join(', ')}.`);
  return nodes as number[];
}

function materialOf(v: unknown, what: string): number {
  const all = [...modelStore.materials.values()];
  const list = `The materials are ${all.map((m) => `${m.id} "${m.name}"`).join(', ')}.`;
  if (v === undefined) {
    if (all.length === 1) return all[0]!.id;
    throw new ToolRefusal(`${what}: say which material, by id or name.`, list);
  }
  const key = String(v).trim().toLowerCase();
  const found = all.filter((m) => String(m.id) === key || m.name.trim().toLowerCase() === key);
  if (found.length !== 1) throw new ToolRefusal(`${what}: ${found.length ? 'several materials are' : 'no material is'} called "${String(v)}".`, list);
  return found[0]!.id;
}

const above = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new ToolRefusal(`${what} must be above zero, given ${JSON.stringify(v)}.`);
  return v;
};

function thicknessOf(v: unknown, what: string): number {
  const t = above(v, `${what}: thickness_m`);
  if (t > 5) throw new ToolRefusal(`${what}: thickness_m is ${t} m.`, 'Write "200 mm" or 0.2 for a slab of 20 cm.');
  return t;
}

const plateList = () => physicalPlates().map((p) => `${p.id} "${p.name}"`).slice(0, 60).join(', ') || 'none';

/** A plate by id or name. */
export function plateOf(key: unknown): PlateEntry {
  const k = String(key ?? '').trim().toLowerCase();
  const found = physicalPlates().filter((p) => String(p.id) === k || p.name.trim().toLowerCase() === k);
  if (found.length !== 1) throw new ToolRefusal(`${found.length ? 'Several plates are' : 'No plate is'} called "${String(key)}".`, `The plates are ${plateList()}.`);
  return found[0]!;
}

function hold(id: number, h: Obj, what: string): string {
  const type = HOLDS[h.type as keyof typeof HOLDS];
  if (!type) throw new ToolRefusal(`${what}: hold type is one of ${Object.keys(HOLDS).join(', ')}.`);
  const { outer } = plateLoops(plateEntry(id)!.group);
  const sides = h.sides === undefined ? outer.map((_, k) => k + 1) : h.sides as number[];
  const wrong = sides.filter((s) => s < 1 || s > outer.length);
  if (wrong.length || !sides.length) throw new ToolRefusal(`${what}: the outline has sides 1 to ${outer.length} (side 1 goes from its first corner to its second); ${wrong.length ? `there is no side ${wrong.join(', ')}` : 'sides is empty'}.`);
  holdPlateSides(id, [...new Set(sides)].map((s) => [outer[s - 1]!, outer[s % outer.length]!] as const), type);
  return `${h.sides === undefined ? 'every side' : `side(s) ${sides.join(', ')}`} held ${h.type}`;
}

function rest(id: number, soil: Obj, what: string): string {
  const ks = above(soil.ks, `${what}: soil ks`);
  const horizontal = soil.hold_horizontal !== false;
  const problem = setPlateShellSpec([id], { springs: { ks, uplift: soil.uplift_free === true, holdHorizontal: horizontal } });
  if (problem) throw new ToolRefusal(`${what}: ${problem}`);
  return `on soil, ks ${sig(ks)} kN/m³${soil.uplift_free === true ? ', free to lift' : ''}${horizontal ? ', held horizontally' : ''}`;
}

export function addPlates(list: readonly Obj[], done: string[]): number[] {
  return list.map((p, k) => {
    const what = `plate ${p.name ? `"${p.name}"` : k + 1}`;
    const outline = loopOf(p.corners, p.nodes, what);
    const holes = ((p.openings ?? []) as Obj[]).map((h, i) => loopOf(h.corners, h.nodes, `${what}, opening ${i + 1}`));
    const mesh = p.mesh_m === undefined ? DEFAULT_MESH_M : above(p.mesh_m, `${what}: mesh_m`);
    if (p.name !== undefined) checkNewName(p.name, physicalPlates().map((x) => x.name), 'plate');
    const made = createPlate({
      outline, holes, materialId: materialOf(p.material, what), thickness: thicknessOf(p.thickness_m, what),
      ...(p.name !== undefined ? { name: String(p.name).trim() } : {}), mesh: { size: mesh, element: 'quad', followMembers: true },
    });
    if ('problem' in made) throw new ToolRefusal(`${what} cannot be made: ${PROBLEMS[made.problem]}.`);
    const said = [`${sig(p.thickness_m)} m thick`, `mesh ${sig(mesh)} m`];
    for (const h of p.hold ?? []) said.push(hold(made.id, h, what));
    if (p.soil !== undefined) said.push(rest(made.id, p.soil, what));
    done.push(`plate ${made.id} "${plateEntry(made.id)!.name}" added: ${said.join(', ')}`);
    return made.id;
  });
}

/** The loads put on the plate's elements one by one, as an imported mesh carries them. */
function elementLoads(p: PlateEntry) {
  const keys = new Set(plateShellKeys(p.id));
  return modelStore.loads.filter((l) => (l.type === 'surface3d' || l.type === 'thermalQuad3d') && (l.data as { fromDef?: number }).fromDef === undefined
    && keys.has(`${(l.data as { on?: string }).on === 'plate' ? 'p' : 'q'}${l.data.quadId}`));
}

function setPlate(s: Obj, done: string[]): void {
  const p = plateOf(s.plate);
  const what = `plate "${p.name}"`;
  const said: string[] = [];
  if (s.thickness_m !== undefined) { const thickness = thicknessOf(s.thickness_m, what); setPlateProperties(p.id, { thickness }); said.push(`${sig(thickness)} m thick`); }
  if (s.material !== undefined) { const materialId = materialOf(s.material, what); setPlateProperties(p.id, { materialId }); said.push(`of ${modelStore.materials.get(materialId)!.name}`); }
  if (s.mesh_m !== undefined && p.surface.meshed?.original) {
    const loaded = elementLoads(p).length > 0;
    const { error } = clearPlateMesh(p.id);
    if (error) throw new ToolRefusal(`${what} carries loads put on single elements of its mesh, which another mesh has no place for.`, 'Take them out (edit_model clear_loads), mesh it again and load the whole plate with add_loads.');
    if (loaded) said.push('the uniform loads of its elements are now loads of the plate');
  }
  if (s.mesh_m !== undefined) { const size = above(s.mesh_m, `${what}: mesh_m`); setPlateMeshSpec([p.id], { size }); said.push(`mesh ${sig(size)} m`); }
  for (const h of s.hold ?? []) said.push(hold(p.id, h, what));
  if (s.soil !== undefined) said.push(rest(p.id, s.soil, what));
  if (s.remove_soil === true) { setPlateShellSpec([p.id], { springs: null }); said.push('off the soil'); }
  if (!said.length) throw new ToolRefusal(`${what}: set gives nothing to change.`);
  done.push(`${what}: ${said.join(', ')}`);
}

const DIRECTIONS: Record<string, P3> = { down: [0, 0, -1], up: [0, 0, 1], '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0] };
export const PLATE_DIRECTIONS = Object.keys(DIRECTIONS);

function loadPlates(l: Obj, caseOf: (v: unknown) => number, done: string[], fresh: readonly number[]): void {
  const plates = l.plates === undefined ? fresh.map((id) => plateEntry(id)!) : (l.plates as unknown[]).map(plateOf);
  if (!plates.length) throw new ToolRefusal('add_loads: say which plates, by id or name.', `The plates are ${plateList()}.`);
  const q = above(l.q, 'add_loads: q');
  const dir = DIRECTIONS[l.direction ?? 'down'];
  if (!dir) throw new ToolRefusal(`add_loads: direction is one of ${PLATE_DIRECTIONS.join(', ')}.`);
  const caseId = caseOf(l.case);
  for (const p of new Set(plates.map((x) => x.id))) {
    const def: FloorLoadDef = {
      caseId, q, target: { by: 'group', groupId: p }, distribution: 'slab',
      ...(l.per_plan_area ? { perPlanArea: true } : {}), ...((l.direction ?? 'down') !== 'down' ? { dir } : {}),
    };
    addFloorLoadDef(`${plateEntry(p)!.name} · q`, def);
  }
  done.push(`${sig(q)} kN/m² ${l.direction ?? 'down'}${l.per_plan_area ? ' per m² of plan' : ''} on ${plates.map((p) => p.name).join(', ')}, case ${caseId}`);
}

/** The area loads written on plates in one case, or in every case, removed with what they wrote. */
export function dropPlateLoads(caseId: number | null, plates: readonly number[] | null = null): number {
  const ids = plates === null
    ? [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' || g.kind === 'curveLoad')
    : plates.flatMap(plateLoadDefs);
  const gone = ids.filter((g) => caseId === null || (g.data as { caseId?: number } | undefined)?.caseId === caseId);
  for (const g of gone) removeFloorLoadDef(g.id);
  const onElements = (plates ?? []).flatMap((id) => elementLoads(plateEntry(id)!)).filter((l) => caseId === null || ((l.data as { caseId?: number }).caseId ?? 1) === caseId).map((l) => l.data.id);
  if (onElements.length) modelStore.removeLoads(onElements);
  return gone.length + onElements.length;
}

export function editPlates(a: Obj, done: string[], caseOf: (v: unknown) => number): void {
  for (const key of a.remove ?? []) { const p = plateOf(key); deletePlate(p.id); done.push(`plate "${p.name}" removed with its mesh and loads`); }
  const fresh = addPlates(a.add ?? [], done);
  for (const s of a.set ?? []) setPlate(s, done);
  for (const r of a.remove_loads ?? []) {
    const p = plateOf(r.plate);
    const n = dropPlateLoads(r.case === undefined ? null : caseOf(r.case), [p.id]);
    if (!n) throw new ToolRefusal(`remove_loads: plate "${p.name}" has no load${r.case === undefined ? '' : ' in that case'}.`);
    done.push(`${n} load(s) removed from plate "${p.name}"`);
  }
  for (const l of a.add_loads ?? []) loadPlates(l, caseOf, done, fresh);
  if (!done.length) throw new ToolRefusal('edit_plates was given nothing to change.');
}

const areaOf = (p: PlateEntry): number => { const g = plateGeometry(modelStore.model as never, p.group); return g ? plateArea(g) : 0; };

/** The weight of the plates, kg, from their area, thickness and material. */
export function plateWeightKg(): number {
  const mass = (area: number, thickness: number, materialId: number) => area * thickness * ((modelStore.materials.get(materialId)?.rho ?? 0) / 9.80665) * 1000;
  return physicalPlates().reduce((kg, p) => kg + mass(areaOf(p), p.surface.thickness, p.surface.materialId), 0) + looseShells().reduce((kg, s) => kg + mass(s.area, s.thickness, s.materialId), 0);
}

export function plateRow(p: PlateEntry): Record<string, unknown> {
  const { outer, holes } = plateLoops(p.group);
  const uniform = liftableLoads(p);
  const others = elementLoads(p).length - uniform.gone.length;
  return {
    id: p.id, name: p.name, kind: p.physical.kind, corners: outer, ...(holes.length ? { openings: holes } : {}), thickness_m: p.surface.thickness,
    material: modelStore.materials.get(p.surface.materialId)?.name ?? p.surface.materialId, area_m2: sig(areaOf(p)), mesh_m: p.surface.mesh.size, elements: plateShellKeys(p.id).length,
    ...(others > 0 ? { loads_on_single_elements: others } : {}),
    loads: [...uniform.cases.map((c) => ({ case: c.caseId, q_kN_m2: sig(c.q) })), ...plateLoadDefs(p.id).map((g) => {
      const d = g.data as unknown as FloorLoadDef;
      return { case: d.caseId, q_kN_m2: d.q, ...(d.perPlanArea ? { per_plan_area: true } : {}), ...(d.dir ? { direction: Object.keys(DIRECTIONS).find((k) => DIRECTIONS[k]!.every((v, i) => v === d.dir![i])) ?? d.dir } : {}) };
    })],
    ...(p.surface.springs ? { soil_ks_kN_m3: p.surface.springs.ks } : {}),
  };
}

/** The columns whose section a slab's mesh holds as one rigid body. */
function columnsInSlabs(): Record<string, unknown> {
  const nodes = [...new Set((modelStore.model.constraints ?? []).flatMap((c) => (c.type === 'rigidLink' && footprintOwners(c).length ? [c.masterNode] : [])))];
  return nodes.length ? { columns_in_slabs: { at_nodes: nodes.slice(0, 60), rule: 'the slab is held over the whole section of the column, as one rigid body with its node, and not at a point' } } : {};
}

/** The plates of the model for its summary; nothing when it has none. */
export function platesSummary(): Record<string, unknown> {
  const all = physicalPlates();
  const shells = modelStore.quads.size + modelStore.plates.size;
  const loose = looseShells().length;
  return {
    ...(all.length ? { plates: all.slice(0, 40).map(plateRow) } : {}),
    ...(all.length > 40 ? { plates_total: all.length } : {}),
    ...(shells ? { shell_elements: shells } : {}),
    ...(loose ? { shells_in_no_plate: { count: loose, note: 'solved and weighed as they are; plate_results does not read them' } } : {}),
    ...columnsInSlabs(),
  };
}
