import { arcEdgeBetween as modelArcEdgeBetween, physicalPlateProblems, plateMeshFeatures, plateStatusOf, type PlateStatus } from '../model/physical/plate-analysis';
import { plateRemeshMessage, wallSlabRefusal } from '../engine/plate-analysis-refusal';
/**
 * Physical plates in the model (`model/physical/plate.ts`): made from an outline, meshed on demand
 * one at a time or many together, meshed again without leaving anything behind, and made ready
 * for an analysis.
 *
 * ── Meshing is planned, then applied ──────────────────────────────
 *
 * `planPlateMeshes` runs the mesher for each plate and changes nothing: the reader sees the count,
 * the quality and what cannot be carried over before anything happens, and a long plan can be
 * stopped between plates. `applyPlateMeshes` puts the planned meshes in as one undo step: each
 * plate's old mesh comes out first (`clearPlateMesh`), so meshing twice never stacks two meshes.
 *
 * ── What a mesh leaves when it goes ───────────────────────────────
 *
 * Its shells, the nodes it created that nothing else holds, and the cuts it made in the members
 * (merged back where the cut node held nothing else, `merge-collinear.ts`). A node of the mesh
 * that something else took meanwhile (a support, a nodal load, a member drawn to it) stays, and
 * the next mesh meets it. Area loads defined on the plate (`floorLoad` definitions targeting it)
 * follow every mesh; a load put by hand on one shell of the mesh cannot, and is reported.
 */
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { physicalDataOf, type PhysicalData } from '../model/physical';
import {
  DEFAULT_PLATE_MESH, gridOfSpec, meshQuality, mitc4Distorted, plateGeometry, plateKindOf, plateLoops, plateMeshInput, plateProblem,
  plateSignature, plateSurfaceOf, type MeshQuality, type PlateMeshSpec, type PlateProblem, type PlateSurface,
} from '../model/physical/plate';
import { generateMesh, MAX_MESH_CELLS, type MeshOutput } from '../model/edit/mesher';
import { frameAlong, gridMesh } from '../model/edit/grid-mesh';
import { applyPlacedMesh, placeMesh, regionOccupied, type MeshPlacement } from '../model/edit/mesh-apply';
import { mergeCollinear } from '../model/edit/merge-collinear';
import { addFloorLoadDef } from './defined-loads';
import { constraintNodes } from '../engine/steel/unbraced-length';
import { meshBeforeAnalysis } from './mesh-policy.svelte';
export { meshBeforeAnalysis };
import type { FloorLoadDef } from '../model/loads/floor-definitions';
import type { ModelGroup } from './model.svelte';

export type { PlateStatus };

export interface PlateEntry { id: number; name: string; group: ModelGroup; physical: PhysicalData; surface: PlateSurface }

/** Every physical plate of the model. */
export function physicalPlates(): PlateEntry[] {
  const out: PlateEntry[] = [];
  for (const g of modelStore.model.groups.values()) {
    const physical = physicalDataOf(g);
    const surface = plateSurfaceOf(g);
    if (physical && surface) out.push({ id: g.id, name: g.name, group: g, physical, surface });
  }
  return out;
}

export function plateEntry(id: number): PlateEntry | null {
  const g = modelStore.model.groups.get(id);
  const physical = g ? physicalDataOf(g) : null;
  const surface = g ? plateSurfaceOf(g) : null;
  return g && physical && surface ? { id, name: g.name, group: g, physical, surface } : null;
}

/** The plate a shell belongs to ("q12" or "p4"), or null. */
export function plateOfShell(key: string): number | null {
  const kind = key[0] === 'q' ? 'quads' : key[0] === 'p' ? 'plates' : null;
  const id = Number(key.slice(1));
  if (!kind || !Number.isFinite(id)) return null;
  for (const p of physicalPlates()) if (p.group.members[kind]?.includes(id)) return p.id;
  return null;
}

/** The physical element other than a plate (a stair, a ramp, a wall) whose mesh holds the shell `key`. */
export function physicalOfShell(key: string): number | null {
  const kind = key[0] === 'q' ? 'quads' : key[0] === 'p' ? 'plates' : null;
  const id = Number(key.slice(1));
  if (!kind || !Number.isFinite(id)) return null;
  for (const g of modelStore.model.groups.values()) if (physicalDataOf(g) && !plateSurfaceOf(g) && g.members[kind]?.includes(id)) return g.id;
  return null;
}

/** The selection keys of a plate's shells. */
export function plateShellKeys(id: number): string[] {
  const g = modelStore.model.groups.get(id);
  return [...(g?.members.quads ?? []).map((q) => `q${q}`), ...(g?.members.plates ?? []).map((p) => `p${p}`)];
}
uiStore.setPlateShellResolver(plateShellKeys);

const plateModel = () => ({ nodes: modelStore.nodes, elements: modelStore.elements });

export const arcEdgeBetween = (a: number, b: number) => modelArcEdgeBetween(modelStore.model, a, b);

let statusMemo: { version: number; groups: unknown; map: Map<number, PlateStatus> } | null = null;

/** Whether a plate has a mesh, and whether it is the one its definition asks for now. */
export function plateStatus(id: number): PlateStatus {
  const version = modelStore.modelVersion;
  if (!statusMemo || statusMemo.version !== version || statusMemo.groups !== modelStore.model.groups) statusMemo = { version, groups: modelStore.model.groups, map: new Map() };
  const hit = statusMemo.map.get(id);
  if (hit) return hit;
  const e = plateEntry(id);
  const s = e ? plateStatusOf(modelStore.model, e.group) : 'invalid';
  statusMemo.map.set(id, s);
  return s;
}

/** The plates whose mesh is missing or out of date. */
export function platesNeedingMesh(): number[] {
  return physicalPlates().filter((p) => { const s = plateStatus(p.id); return s === 'unmeshed' || s === 'stale'; }).map((p) => p.id);
}

// ─── Making a plate ──────────────────────────────────────────────

export interface NewPlate {
  outline: number[]; holes?: number[][]; materialId: number; thickness: number; name?: string; mesh?: PlateMeshSpec;
  /** Indices of `outline` that are points of curved sides (`PlateSurface.arcMids`). */
  arcMids?: number[];
  /** A side between two nodes a curved member joins follows the member (default true). */
  followArcs?: boolean;
}

/** An outline with the sides a curved member joins made curved, through the member's middle node. */
function withMemberArcs(outline: number[], arcMids: number[]): { outline: number[]; arcMids: number[] } {
  const out: number[] = [];
  const mids: number[] = [];
  const given = new Set(arcMids);
  for (let k = 0; k < outline.length; k++) {
    if (given.has(k)) mids.push(out.length);
    out.push(outline[k]!);
    const a = outline[k]!, b = outline[(k + 1) % outline.length]!;
    if (given.has(k) || given.has((k + 1) % outline.length)) continue;
    const edge = arcEdgeBetween(a, b);
    if (edge && edge.nodes.length >= 3) { mids.push(out.length); out.push(edge.nodes[Math.floor(edge.nodes.length / 2)]!); }
  }
  return { outline: out, arcMids: mids };
}

/** A plate from an outline of nodes; one undo step. The problem when the nodes make none. */
export function createPlate(p: NewPlate): { id: number } | { problem: PlateProblem } {
  const holes = p.holes ?? [];
  const arcs = p.followArcs === false ? { outline: p.outline, arcMids: p.arcMids ?? [] } : withMemberArcs(p.outline, p.arcMids ?? []);
  const problem = plateProblem(plateModel(), arcs.outline, holes, arcs.arcMids);
  if (problem) return { problem };
  p = { ...p, outline: arcs.outline };
  const surface: PlateSurface = { loops: [p.outline.length, ...holes.map((h) => h.length)], materialId: p.materialId, thickness: p.thickness, mesh: { ...(p.mesh ?? DEFAULT_PLATE_MESH) }, ...(arcs.arcMids.length ? { arcMids: arcs.arcMids } : {}) };
  const temp = { id: 0, members: { nodes: [...p.outline, ...holes.flat()] }, data: { surface } };
  const geo = plateGeometry(plateModel(), temp)!;
  const physical: PhysicalData & { surface: PlateSurface } = { kind: plateKindOf(geo), provenance: 'declared', surface };
  const taken = new Set(physicalPlates().map((e) => e.name));
  let n = physicalPlates().length + 1;
  while (taken.has(`P${n}`)) n++;
  const id = modelStore.addGroup(p.name ?? `P${n}`, 'physicalMember', temp.members, { data: physical as unknown as Record<string, unknown> });
  return { id };
}

function writeSurface(id: number, surface: PlateSurface | ((s: PlateSurface) => PlateSurface)): void {
  const g = modelStore.model.groups.get(id);
  const d = g ? physicalDataOf(g) : null;
  const s = g ? plateSurfaceOf(g) : null;
  if (!g || !d || !s) return;
  const next = typeof surface === 'function' ? surface(s) : surface;
  modelStore.setGroupData(id, { ...d, surface: next } as unknown as Record<string, unknown>);
}

/** The offset that puts a plate's `face` on its nodes, for a thickness. */
const faceOffset = (face: PlateSurface['face'], thickness: number, rise = 0) =>
  face ? { frame: 'global' as const, x: 0, y: 0, z: rise + (face === 'top' ? -1 : 1) * thickness / 2 } : undefined;

/** How far up a plate's middle surface lies from its nodes, m: where its shells will be once meshed. */
export function plateFaceShift(surface: PlateSurface): number {
  return faceOffset(surface.face, surface.thickness, surface.rise)?.z ?? 0;
}

/** Every shell of a plate offset so its face lies on its nodes, by its own thickness, unless the shell was offset by hand. */
function seatPlateFace(quads: readonly number[], plates: readonly number[], surface: PlateSurface, force = false): void {
  if (!surface.face) return;
  for (const q of quads) {
    const shell = modelStore.quads.get(q);
    if (shell && (force || !shell.offset || isFaceOffset(shell.offset, surface, shell.thickness))) modelStore.setShellOffset('quad', q, faceOffset(surface.face, shell.thickness ?? surface.thickness, surface.rise)!);
  }
  for (const q of plates) {
    const shell = modelStore.plates.get(q);
    if (shell && (force || !shell.offset || isFaceOffset(shell.offset, surface, shell.thickness))) modelStore.setShellOffset('plate', q, faceOffset(surface.face, shell.thickness ?? surface.thickness, surface.rise)!);
  }
}

/** Whether a shell's offset is the one its plate's face gives it (for any of the plate's thicknesses), not one set by hand. */
function isFaceOffset(off: { x?: number; y?: number; z?: number } | undefined, surface: PlateSurface, thickness?: number): boolean {
  if (!off || !surface.face) return false;
  if (Math.abs(off.x ?? 0) > 1e-9 || Math.abs(off.y ?? 0) > 1e-9) return false;
  const ts = [thickness, surface.thickness, ...(surface.zones ?? []).map((z) => z.thickness)].filter((t): t is number => t !== undefined);
  return ts.some((t) => Math.abs((off.z ?? 0) - faceOffset(surface.face, t, surface.rise)!.z) < 1e-9);
}

/** The shells of a plate inside one of its zones take the zone's thickness; the others the plate's. */
function applyThicknessZones(quads: readonly number[], plates: readonly number[], surface: PlateSurface): void {
  const zones = surface.zones ?? [];
  const inZone = (nodes: readonly number[]) => {
    const pts = nodes.map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (!pts.length) return undefined;
    const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts.reduce((a, p) => a + p.y, 0) / pts.length };
    return zones.find((z) => pointInRing(c, z.outline));
  };
  for (const q of quads) { const shell = modelStore.quads.get(q); if (shell) { const z = inZone(shell.nodes); const t = z?.thickness ?? surface.thickness; if (shell.thickness !== t) modelStore.updateQuad(q, { thickness: t }); } }
  for (const q of plates) { const shell = modelStore.plates.get(q); if (shell) { const z = inZone(shell.nodes); const t = z?.thickness ?? surface.thickness; if (shell.thickness !== t) modelStore.updatePlate(q, { thickness: t }); } }
}

function pointInRing(p: { x: number; y: number }, ring: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if ((yi > p.y) !== (yj > p.y) && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Give a plate its zones of another thickness, on its definition and on the shells it has now; one undo step. */
export function setPlateZones(id: number, zones: PlateSurface['zones']): void {
  const e = plateEntry(id);
  if (!e) return;
  modelStore.batch(() => {
    writeSurface(id, (s) => { const { zones: _z, ...rest } = s; void _z; return zones && zones.length ? { ...rest, zones } : rest; });
    const next = plateEntry(id)!;
    applyThicknessZones(next.group.members.quads ?? [], next.group.members.plates ?? [], next.surface);
    seatPlateFace(next.group.members.quads ?? [], next.group.members.plates ?? [], next.surface, true);
  });
}

/** Raise or lower a slab off its level (its nodes stay; its face goes up), on its definition and its shells; one undo step. */
export function setPlateRise(id: number, rise: number): void {
  const e = plateEntry(id);
  if (!e || !Number.isFinite(rise)) return;
  modelStore.batch(() => {
    writeSurface(id, (s) => { const { rise: _r, ...rest } = s; void _r; return Math.abs(rise) > 1e-9 ? { ...rest, rise } : rest; });
    if (e.surface.face) seatPlateFace(e.group.members.quads ?? [], e.group.members.plates ?? [], { ...e.surface, rise }, true);
  });
}

/** Change a plate's material or thickness, on its definition and its shells; one undo step. */
export function setPlateProperties(id: number, props: { materialId?: number; thickness?: number }): void {
  const e = plateEntry(id);
  if (!e) return;
  if (props.thickness !== undefined && !(props.thickness > 0)) return;
  if (props.materialId !== undefined && !modelStore.materials.has(props.materialId)) return;
  modelStore.batch(() => {
    writeSurface(id, (s) => ({ ...s, ...props }));
    for (const q of e.group.members.quads ?? []) modelStore.updateQuad(q, props);
    for (const q of e.group.members.plates ?? []) modelStore.updatePlate(q, props);
    const surface = { ...e.surface, ...props };
    if (props.thickness !== undefined && surface.zones?.length) applyThicknessZones(e.group.members.quads ?? [], e.group.members.plates ?? [], surface);
    if (props.thickness !== undefined && e.surface.face) seatPlateFace(e.group.members.quads ?? [], e.group.members.plates ?? [], surface, true);
  });
}

/**
 * A shell's material or thickness, as every table and panel edits it. A shell of a physical
 * plate's mesh is the plate's: the edit goes to the plate (its definition and its whole mesh),
 * so a remesh does not undo it and the plate never says one thing while its elements say another.
 * Returns the plates edited that way, for the caller to say so.
 */
export function setShellProperties(keys: readonly string[], patch: { materialId?: number; thickness?: number }): number[] {
  const plates = new Set<number>();
  modelStore.batch(() => {
    for (const k of keys) {
      const plate = plateOfShell(k);
      if (plate !== null) { plates.add(plate); continue; }
      const id = Number(k.slice(1));
      if (k[0] === 'p') modelStore.updatePlate(id, patch); else modelStore.updateQuad(id, patch);
    }
    for (const id of plates) setPlateProperties(id, patch);
  });
  return [...plates];
}

/** Change how a plate is to be meshed. Its mesh, if any, is then out of date. */
export function setPlateMeshSpec(ids: readonly number[], spec: Partial<PlateMeshSpec>): void {
  modelStore.batch(() => { for (const id of ids) writeSurface(id, (s) => ({ ...s, mesh: { ...s.mesh, ...spec } })); });
}

/** Replace a plate's holes (node loops); one undo step. The problem when they do not fit. */
export function setPlateHoles(id: number, holes: number[][]): PlateProblem | null {
  const e = plateEntry(id);
  if (!e) return 'needNodes';
  const loops = plateLoops(e.group);
  // The outline's curved sides stay; a hole is straight-sided when replaced this way.
  const outerArcs = (e.surface.arcMids ?? []).filter((k) => k < loops.outer.length);
  const problem = plateProblem(plateModel(), loops.outer, holes, outerArcs);
  if (problem) return problem;
  modelStore.batch(() => {
    modelStore.setGroupMembers(id, { ...e.group.members, nodes: [...loops.outer, ...holes.flat(), ...loops.owned] });
    writeSurface(id, (s) => ({ ...s, loops: [loops.outer.length, ...holes.map((h) => h.length)], ...(outerArcs.length ? { arcMids: outerArcs } : { arcMids: undefined }) }));
  });
  return null;
}

/**
 * Make an outline side curved through a node, or straight again (`mid` null). `side` k is the
 * side from the k-th corner of the outline (curved sides' points not counted) to the next.
 */
export function setPlateSideArc(id: number, side: number, mid: number | null): PlateProblem | null {
  const e = plateEntry(id);
  if (!e) return 'needNodes';
  const loops = plateLoops(e.group);
  const mids = new Set((e.surface.arcMids ?? []).filter((k) => k < loops.outer.length));
  // Corners: the outline's nodes that are not arc points; the side from corner `side`.
  const corners = loops.outer.map((_, k) => k).filter((k) => !mids.has(k));
  const at = corners[side];
  if (at === undefined) return 'needNodes';
  const next = (at + 1) % loops.outer.length;
  const outer = [...loops.outer];
  let arcList = [...mids];
  let corner = at;
  if (mids.has(next)) {
    outer.splice(next, 1);
    arcList = arcList.filter((k) => k !== next).map((k) => (k > next ? k - 1 : k));
    if (next < corner) corner--;
  }
  if (mid !== null) { const pos = corner + 1; outer.splice(pos, 0, mid); arcList = arcList.map((k) => (k >= pos ? k + 1 : k)); arcList.push(pos); }
  const problem = plateProblem(plateModel(), outer, loops.holes, arcList);
  if (problem) return problem;
  modelStore.batch(() => {
    modelStore.setGroupMembers(id, { ...e.group.members, nodes: [...outer, ...loops.holes.flat(), ...loops.owned] });
    writeSurface(id, (s) => ({ ...s, loops: [outer.length, ...loops.holes.map((h) => h.length)], ...(arcList.length ? { arcMids: arcList.sort((x, y) => x - y) } : { arcMids: undefined }) }));
  });
  return null;
}

/** The outline's sides: each one's corners, and the node it passes through when curved. */
export function plateSides(id: number): Array<{ from: number; to: number; mid: number | null }> {
  const e = plateEntry(id);
  if (!e) return [];
  const { outer } = plateLoops(e.group);
  const mids = new Set(e.surface.arcMids ?? []);
  const out: Array<{ from: number; to: number; mid: number | null }> = [];
  for (let k = 0; k < outer.length; k++) {
    if (mids.has(k)) continue;
    const n1 = (k + 1) % outer.length;
    if (mids.has(n1)) out.push({ from: outer[k]!, to: outer[(n1 + 1) % outer.length]!, mid: outer[n1]! });
    else out.push({ from: outer[k]!, to: outer[n1]!, mid: null });
  }
  return out;
}

/** An area load on the whole plate, kept as a definition so that it follows every mesh. */
export function addPlateLoad(id: number, caseId: number, q: number, name?: string): number | null {
  const e = plateEntry(id);
  if (!e || !Number.isFinite(q)) return null;
  const def: FloorLoadDef = { caseId, q, target: { by: 'group', groupId: id }, distribution: 'slab' };
  return addFloorLoadDef(name ?? `${e.name} · q`, def);
}

/** The area-load definitions that target a plate. */
export function plateLoadDefs(id: number): ModelGroup[] {
  return [...modelStore.model.groups.values()].filter((g) => {
    if (g.kind !== 'floorLoad') return false;
    const t = (g.data as unknown as FloorLoadDef | undefined)?.target;
    return t?.by === 'group' && t.groupId === id;
  });
}

// ─── Meshing ─────────────────────────────────────────────────────

export type PlateMeshRefusalReason = 'invalid' | 'tooManyCells' | 'cannotMesh' | 'occupied' | 'ambiguousSweep' | 'shellEdits';

export interface PlateMeshPlan {
  id: number;
  name: string;
  spec: PlateMeshSpec;
  /** Null when refused, with the reason. */
  mesh: MeshOutput | null;
  refused?: PlateMeshRefusalReason;
  version: number;
  cells: number;
  quality: MeshQuality | null;
  signature: string;
  input: ReturnType<typeof plateMeshInput> | null;
  /** Loads put by hand on shells of the current mesh, which a new mesh cannot carry. */
  localLoads: number;
  /** Nodes of the current mesh that something else holds, which stay and are met by the new one. */
  keptNodes: number;
  /** The element asked for and what the mesher gives: quadrilaterals from triangles, outside the structured paths. */
  mixed: boolean;
  /** A grid's mesh: its rectangles, the strip along the boundary, and the rectangles' sides as they came out. */
  grid?: { gridCells: number; bandCells: number; cellA: number; cellB: number };
}

/** Every node something holds; `except` a plate whose own outline and mesh do not count. */
const held = (except?: number): Set<number> => {
  const s = new Set<number>();
  for (const e of modelStore.elements.values()) { s.add(e.nodeI); s.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) q.nodes.forEach((n) => s.add(n));
  for (const p of modelStore.plates.values()) p.nodes.forEach((n) => s.add(n));
  for (const sp of modelStore.supports.values()) s.add(sp.nodeId);
  for (const l of modelStore.loads) if ('nodeId' in l.data) s.add((l.data as { nodeId: number }).nodeId);
  for (const n of constraintNodes(modelStore.model.constraints)) s.add(n);
  for (const g of modelStore.model.groups.values()) if (g.id !== except) g.members.nodes?.forEach((n) => s.add(n));
  return s;
};

function localLoadsOn(e: PlateEntry): number {
  const quads = new Set(e.group.members.quads ?? []), plates = new Set(e.group.members.plates ?? []);
  return modelStore.loads.filter((l) => {
    if (l.type !== 'surface3d' && l.type !== 'thermalQuad3d') return false;
    const d = l.data as { quadId: number; on?: string; fromDef?: number };
    if (d.fromDef !== undefined) return false;
    return d.on === 'plate' ? plates.has(d.quadId) : quads.has(d.quadId);
  }).length;
}

/** Nodes of a plate's mesh that something other than its own shells holds. */
function keptMeshNodes(e: PlateEntry): number {
  const owned = plateLoops(e.group).owned;
  if (!owned.length) return 0;
  const mine = new Set([...(e.group.members.quads ?? []).map((q) => `q${q}`), ...(e.group.members.plates ?? []).map((p) => `p${p}`)]);
  const busy = new Set<number>();
  for (const sp of modelStore.supports.values()) busy.add(sp.nodeId);
  for (const l of modelStore.loads) if ('nodeId' in l.data) busy.add((l.data as { nodeId: number }).nodeId);
  for (const q of modelStore.quads.values()) if (!mine.has(`q${q.id}`)) q.nodes.forEach((n) => busy.add(n));
  for (const p of modelStore.plates.values()) if (!mine.has(`p${p.id}`)) p.nodes.forEach((n) => busy.add(n));
  return owned.filter((n) => busy.has(n)).length;
}

/**
 * The mesh each plate would get, without changing the model. `spec` overrides each plate's own
 * settings (the batch's common settings). Yields between plates and stops when `signal` aborts.
 */
export async function planPlateMeshes(ids: readonly number[], spec?: Partial<PlateMeshSpec>, opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}): Promise<PlateMeshPlan[] | null> {
  const out: PlateMeshPlan[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (opts.signal?.aborted) return null;
    const plan = planPlateMesh(ids[i]!, spec);
    if (plan) out.push(plan);
    opts.onProgress?.(i + 1, ids.length);
    // Give the page a frame between plates, so a long batch can be watched and stopped.
    if (ids.length > 1) await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

/** One plate's plan, synchronously. */
export function planPlateMesh(id: number, specOverride?: Partial<PlateMeshSpec>): PlateMeshPlan | null {
  const e = plateEntry(id);
  if (!e) return null;
  const spec = { ...e.surface.mesh, ...(specOverride ?? {}) };
  const base = { id, name: e.name, spec, version: modelStore.modelVersion, localLoads: localLoadsOn(e), keptNodes: keptMeshNodes(e) };
  const f = plateMeshFeatures(modelStore.model, e.group, spec);
  if (f.refused) return { ...base, mesh: null, refused: f.refused, cells: 0, quality: null, signature: '', input: null, mixed: false };
  const input = plateMeshInput(f.geo, spec, f.features);
  const signature = plateSignature(f.geo, spec, f.features);
  // A plate far past the cap would be a long wait for a refusal: estimate from the area first.
  const estimate = plateAreaEstimate(f.geo, spec);
  if (estimate > MAX_MESH_CELLS * 1.5) return { ...base, mesh: null, refused: 'tooManyCells', cells: Math.round(estimate), quality: null, signature, input, mixed: false };
  const preview = (mesh: MeshOutput, mixed: boolean, grid?: PlateMeshPlan['grid']): PlateMeshPlan => {
    if (placePlateEdits(e, mesh) === null) {
      return { ...base, mesh: null, refused: 'shellEdits', cells: 0, quality: null, signature, input, mixed: false };
    }
    return { ...base, mesh, cells: mesh.cells.length, quality: meshQuality(mesh), signature, input, mixed, grid };
  };
  const grid = gridOfSpec(spec);
  if (grid) {
    const frame = grid.orient === 'globalX' ? frameAlong(f.geo.frame, [1, 0, 0]) : f.geo.frame;
    const g = gridMesh({
      outer: f.geo.outer, holes: f.geo.holes, frame, a: grid.a, b: grid.b, element: 'quad',
      ...(input.sides ? { sides: input.sides } : {}), fixedPoints: input.fixedPoints ?? [], fixedSegments: input.fixedSegments ?? [],
    });
    if (!g) return { ...base, mesh: null, refused: 'cannotMesh', cells: 0, quality: null, signature, input, mixed: false };
    if (g.cells.length > MAX_MESH_CELLS) return { ...base, mesh: null, refused: 'tooManyCells', cells: g.cells.length, quality: null, signature, input, mixed: false };
    const { gridCells, bandCells, cellA, cellB, ...mesh } = g;
    return preview(mesh, bandCells > 0, { gridCells, bandCells, cellA, cellB });
  }
  // Quads off a grid are three per triangle, distorted, and too stiff in membrane bending (#798): such a plate is meshed in
  // triangles. So is one whose structured mesh came out skewed, its opposite sides met at different points.
  const free = generateMesh(input);
  const mesh = spec.element === 'quad' && (!free || !free.structured || distorted(free)) ? generateMesh({ ...input, element: 'tri' }) ?? free : free;
  if (!mesh) return { ...base, mesh: null, refused: 'cannotMesh', cells: 0, quality: null, signature, input, mixed: false };
  if (mesh.cells.length > MAX_MESH_CELLS) return { ...base, mesh: null, refused: 'tooManyCells', cells: mesh.cells.length, quality: null, signature, input, mixed: false };
  return preview(mesh, spec.element === 'quad' && !mesh.structured);
}

/** Whether a mesh has a four-node cell the engine would withhold as distorted. */
const distorted = (m: Pick<MeshOutput, 'points' | 'cells'>): boolean => m.cells.some((c) => c.length === 4 && mitc4Distorted(c.map((i) => m.points[i]!)));

function plateAreaEstimate(geo: NonNullable<ReturnType<typeof plateGeometry>>, spec: PlateMeshSpec): number {
  const proj = (l: typeof geo.outer) => { let s = 0; const f = geo.frame; for (let i = 0; i < l.length; i++) { const a = l[i]!, b = l[(i + 1) % l.length]!; const ua = (a[0] - f.o[0]) * f.u[0] + (a[1] - f.o[1]) * f.u[1] + (a[2] - f.o[2]) * f.u[2], va = (a[0] - f.o[0]) * f.v[0] + (a[1] - f.o[1]) * f.v[1] + (a[2] - f.o[2]) * f.v[2]; const ub = (b[0] - f.o[0]) * f.u[0] + (b[1] - f.o[1]) * f.u[1] + (b[2] - f.o[2]) * f.u[2], vb = (b[0] - f.o[0]) * f.v[0] + (b[1] - f.o[1]) * f.v[1] + (b[2] - f.o[2]) * f.v[2]; s += ua * vb - ub * va; } return Math.abs(s / 2); };
  const area = proj(geo.outer) - geo.holes.reduce((s, h) => s + proj(h), 0);
  const grid = gridOfSpec(spec);
  return area / (grid ? grid.a * grid.b : spec.size * spec.size);
}

/**
 * Take a plate's mesh out: its shells, the cuts it made in the members where nothing else holds
 * the cut, and the nodes it created that nothing holds. The plate keeps its definition and its
 * area loads. One undo step with the caller's.
 */
export function clearPlateMesh(id: number): { removedNodes: number; keptNodes: number } {
  return removePlateMesh(id);
}

function removePlateMesh(id: number, preserveNodes?: ReadonlySet<number>): { removedNodes: number; keptNodes: number } {
  const e = plateEntry(id);
  if (!e) return { removedNodes: 0, keptNodes: 0 };
  const loops = plateLoops(e.group);
  const owned = new Set(loops.owned);
  let removedNodes = 0, keptNodes = 0;
  modelStore.batch(() => {
    if (e.group.members.quads?.length || e.group.members.plates?.length) modelStore.bulkMutate(() => {
      for (const q of e.group.members.quads ?? []) if (modelStore.quads.has(q)) modelStore.removeQuad(q);
      for (const p of e.group.members.plates ?? []) if (modelStore.plates.has(p)) modelStore.removePlate(p);
    });
    // The members the mesh cut, whole again where the cut node is the mesh's and holds nothing else.
    const cut = [...modelStore.elements.values()].filter((el) => owned.has(el.nodeI) || owned.has(el.nodeJ)).map((el) => el.id);
    if (cut.length) removedNodes += mergeCollinear(cut, preserveNodes).removedNodes;
    const h = held(id);
    if (owned.size) modelStore.bulkMutate(() => {
      for (const n of owned) {
        if (!modelStore.nodes.has(n) || preserveNodes?.has(n)) continue;
        if (h.has(n)) { keptNodes++; continue; }
        modelStore.removeNode(n); removedNodes++;
      }
    });
    const g = modelStore.model.groups.get(id)!;
    modelStore.setGroupMembers(id, { ...g.members, nodes: [...loops.outer, ...loops.holes.flat()], quads: [], plates: [] });
    writeSurface(id, (s) => { const { meshed: _m, ...rest } = s; return rest; });
  });
  return { removedNodes, keptNodes };
}

function editedPlateShells(e: PlateEntry) {
  const quads = (e.group.members.quads ?? []).flatMap(id => {
    const quad = modelStore.quads.get(id);
    return quad && ((quad.offset !== undefined && !isFaceOffset(quad.offset, e.surface, quad.thickness)) || quad.curved) ? [quad] : [];
  });
  const plates = (e.group.members.plates ?? []).flatMap(id => {
    const plate = modelStore.plates.get(id);
    return plate?.offset !== undefined && !isFaceOffset(plate.offset, e.surface, plate.thickness) ? [plate] : [];
  });
  return [...quads, ...plates];
}

export const hasPlateShellEdits = (e: PlateEntry): boolean => editedPlateShells(e).length > 0;

function cycleKey(nodes: readonly number[]): string {
  const first = nodes.indexOf(Math.min(...nodes));
  return [...nodes.slice(first), ...nodes.slice(0, first)].join(',');
}

function cellFootprint(nodes: readonly number[]): string {
  return [...nodes].sort((a, b) => a - b).join(',');
}

function placePlateEdits(e: PlateEntry, mesh: MeshOutput): MeshPlacement | undefined | null {
  const edits = editedPlateShells(e);
  if (!edits.length) return undefined;
  const placement = placeMesh(mesh);
  const owned = new Set(plateLoops(e.group).owned);
  const shifted = placement.nodeIds.some((id, i) => {
    if (!owned.has(id)) return false;
    const [x, y, z] = mesh.points[i]!;
    const node = modelStore.nodes.get(id)!;
    return node.x !== x || node.y !== y || (node.z ?? 0) !== z;
  });
  if (shifted) return null;

  const byFootprint = new Map<string, MeshPlacement['cells'][number] | null>();
  for (const cell of placement.cells) {
    const key = cellFootprint(cell.nodes);
    byFootprint.set(key, byFootprint.has(key) ? null : cell);
  }
  for (const edit of edits) {
    const key = cellFootprint(edit.nodes);
    const cell = byFootprint.get(key);
    if (!cell || cycleKey(cell.nodes) !== cycleKey(edit.nodes)) return null;
    byFootprint.delete(key);
    cell.nodes = [...edit.nodes];
    cell.offset = edit.offset;
    if ('curved' in edit && edit.curved) cell.curved = true;
  }
  return placement;
}

export interface PlateMeshReport { plates: number; cells: number; refused: Array<{ id: number; reason: PlateMeshRefusalReason }>; droppedLocalLoads: number; keptNodes: number }

export function applyPlateMeshes(plans: readonly PlateMeshPlan[]): PlateMeshReport {
  const report: PlateMeshReport = { plates: 0, cells: 0, refused: [], droppedLocalLoads: 0, keptNodes: 0 };
  const prepare = (planned: PlateMeshPlan, replan: boolean) => {
    const refuse = (reason: PlateMeshRefusalReason) => { report.refused.push({ id: planned.id, reason }); return null; };
    if (!planned.mesh || !planned.input) return refuse(planned.refused ?? 'cannotMesh');
    const p = replan || planned.version !== modelStore.modelVersion ? planPlateMesh(planned.id, planned.spec) : planned;
    if (!p?.mesh || !p.input) return refuse(p?.refused ?? 'cannotMesh');
    const { mesh } = p;
    const e = plateEntry(p.id);
    if (!e) return refuse('invalid');
    const placement = placePlateEdits(e, mesh);
    if (placement === null) return refuse('shellEdits');
    if (regionOccupied(p.input, mesh.plane, undefined, e.group.members)) return refuse('occupied');
    return () => {
      const oldOwned = new Set(plateLoops(e.group).owned);
      const preserve = placement ? new Set(placement.nodeIds.filter(n => !placement.newNodes.has(n))) : undefined;
      report.droppedLocalLoads += p.localLoads;
      report.keptNodes += removePlateMesh(p.id, preserve).keptNodes;
      const before = new Set(modelStore.nodes.keys());
      const r = applyPlacedMesh(mesh, { materialId: e.surface.materialId, thickness: e.surface.thickness, splitBeams: p.spec.followMembers }, placement ?? placeMesh(mesh));
      const created = [...new Set(r.nodeIds)].filter(n => !before.has(n) || (preserve?.has(n) && oldOwned.has(n)));
      const g = modelStore.model.groups.get(p.id)!;
      const loops = plateLoops(g);
      modelStore.setGroupMembers(p.id, { ...g.members, nodes: [...loops.outer, ...loops.holes.flat(), ...created], quads: r.quads, plates: r.plates });
      applyThicknessZones(r.quads, r.plates, e.surface);
      seatPlateFace(r.quads, r.plates, e.surface);
      writeSurface(p.id, (s) => ({ ...s, mesh: p.spec, meshed: { signature: p.signature, cells: r.quads.length + r.plates.length, quality: p.quality! } }));
      report.plates++;
      report.cells += r.quads.length + r.plates.length;
    };
  };
  for (const [i, plan] of plans.entries()) {
    const apply = prepare(plan, false);
    if (!apply) continue;
    modelStore.batch(() => {
      apply();
      for (const next of plans.slice(i + 1)) prepare(next, true)?.();
    });
    break;
  }
  return report;
}

/** Remove a plate with its mesh and its area loads; one undo step. */
export function deletePlate(id: number): void {
  if (!plateEntry(id)) return;
  modelStore.batch(() => {
    clearPlateMesh(id);
    for (const d of plateLoadDefs(id)) modelStore.removeGroup(d.id);
    const g = modelStore.model.groups.get(id);
    const corner = new Set(g?.members.nodes ?? []);
    modelStore.removeGroup(id);
    // Outline nodes that held only the plate go with it.
    const h = held();
    for (const n of corner) if (modelStore.nodes.has(n) && !h.has(n)) modelStore.removeNode(n);
  });
}

// ─── Before an analysis ──────────────────────────────────────────

export type PlatePreparation =
  | { ok: true; meshed: number; cells: number }
  | { ok: false; reason: 'needsMesh' | 'invalid'; plates: string[] }
  | { ok: false; reason: 'wallSlab' | 'remeshBlocked'; error: string }
  | { ok: false; reason: 'refused'; plates: string[] }
  | { ok: false; reason: 'localLoads'; plates: string[] };

/**
 * Mesh what an analysis needs and nothing else: the plates with no mesh or an out-of-date one,
 * each at its own settings, as one undo step. With meshing before the analysis turned off, says
 * which plates stop it instead. Runs once per solve, before its inputs are taken.
 */
export function preparePlatesForAnalysis(): PlatePreparation {
  for (const fn of beforePlateAnalysis) fn();
  const { invalid, ambiguousSweep, needsMesh } = physicalPlateProblems(modelStore.model);
  if (ambiguousSweep.length) return { ok: false, reason: 'remeshBlocked', error: ambiguousSweep.map(name => plateRemeshMessage(name, 'ambiguousSweep')).join(' ') };
  if (invalid.length) return { ok: false, reason: 'invalid', plates: invalid };
  const checked = (meshed: number, cells: number): PlatePreparation => {
    if (meshed) {
      const { invalid, ambiguousSweep, needsMesh } = physicalPlateProblems(modelStore.model);
      if (ambiguousSweep.length) return { ok: false, reason: 'remeshBlocked', error: ambiguousSweep.map(name => plateRemeshMessage(name, 'ambiguousSweep')).join(' ') };
      if (invalid.length) return { ok: false, reason: 'invalid', plates: invalid };
      if (needsMesh.length) return { ok: false, reason: 'needsMesh', plates: needsMesh.map(p => p.name) };
    }
    const error = wallSlabRefusal(modelStore.model);
    return error ? { ok: false, reason: 'wallSlab', error } : { ok: true, meshed, cells };
  };
  let need = needsMesh.map(p => p.id);
  if (!need.length) return checked(0, 0);
  const names = (ids: number[]) => ids.map((id) => plateEntry(id)?.name ?? `#${id}`);
  if (!meshBeforeAnalysis.value) return { ok: false, reason: 'needsMesh', plates: names(need) };
  let plates = 0, cells = 0;
  for (let round = 0; round < MESH_ROUNDS && need.length; round++) {
    const plans: PlateMeshPlan[] = [];
    for (const id of need) {
      const plan = planPlateMesh(id);
      if (!plan) return { ok: false, reason: 'invalid', plates: names([id]) };
      plans.push(plan);
    }
    // Loads put by hand on the old mesh's elements cannot follow a new mesh: the plate is meshed
    // from its panel, whose plan lists them, never here where they would vanish unseen.
    const loaded = plans.filter((p) => p.localLoads > 0);
    if (loaded.length) return { ok: false, reason: 'localLoads', plates: names(loaded.map((p) => p.id)) };
    const r = applyPlateMeshes(plans);
    if (r.refused.length) {
      const messages = r.refused.flatMap(({ id, reason }) => {
        const message = plateRemeshMessage(names([id])[0]!, reason);
        return message ? [message] : [];
      });
      if (messages.length) return { ok: false, reason: 'remeshBlocked', error: messages.join(' ') };
      return { ok: false, reason: 'refused', plates: names(r.refused.map(x => x.id)) };
    }
    plates += r.plates; cells += r.cells;
    // A mesh can put nodes on a neighbour meshed before it in this pass: that neighbour is meshed again, to meet them.
    const after = physicalPlateProblems(modelStore.model);
    if (after.invalid.length || after.ambiguousSweep.length) break;
    need = after.needsMesh.map(p => p.id);
  }
  return checked(plates, cells);
}

const beforePlateAnalysis: Array<() => void> = [];
/** What must be in the model before its plates are meshed for an analysis (a slab's ribs, `model/building/slab-ribs.ts`). */
export function onBeforePlateAnalysis(fn: () => void): void { if (!beforePlateAnalysis.includes(fn)) beforePlateAnalysis.push(fn); }

/** Passes over the plates a mesh left out of date before the analysis gives up and names them. */
const MESH_ROUNDS = 4;

/**
 * The plates a marquee takes: by their shells when meshed (all of them in a window, any of them
 * across), by their outline's nodes when not.
 */
export function platesInMarquee(shells: ReadonlySet<string>, nodeIn: (id: number) => boolean, isWindow: boolean): number[] {
  const out: number[] = [];
  for (const p of physicalPlates()) {
    const keys = plateShellKeys(p.id);
    const hit = keys.length
      ? (isWindow ? keys.every((k) => shells.has(k)) : keys.some((k) => shells.has(k)))
      : (() => { const n = plateLoops(p.group).outer; return isWindow ? n.every(nodeIn) : n.some(nodeIn); })();
    if (hit) out.push(p.id);
  }
  return out;
}
