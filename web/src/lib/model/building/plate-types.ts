/**
 * Every plate as one list of types, whatever drew it: a slab of the building or of the plate tool,
 * a wall, a stair or ramp of the building, an inclined plate, or shells drawn one by one. Which
 * types a plate takes follows how it lies: a flat one any slab, an inclined one any slab or a
 * stair or ramp, an upright one any wall. Shells that are no element yet become one when they are
 * given a type, a piece per set of shells that touch and lie alike.
 */
import { modelStore } from '../../store/model.svelte';
import { addFloorLoadDef, removeFloorLoadDef } from '../../store/defined-loads';
import { deadCaseId, liveCaseId } from '../../store/use-zones';
import { createPlate, physicalOfShell, plateOfShell } from '../../store/physical-plates';
import { physicalDataOf } from '../physical';
import type { FloorLoadDef } from '../loads/floor-definitions';
import { declare, nextName, patchGroupData } from './declare';
import { editCirculation, editSlab, slabState, type SlabState } from './element-edits';
import { deleteCirculation, storedCirculations, type StoredCirculation } from './circulation-on-plan';
import { flightCorners3 } from './circulation';
import { deleteElements, selectPhysical } from './edit-physical';
import { physicalGroups } from '../../store/physical';
import { editWallSystem, wallState, WALL_TYPES, type WallState } from './wall-systems';
import { seatSlabSystem } from './slab-systems';

export type PlateTilt = 'flat' | 'inclined' | 'upright';
export const SLAB_TYPES = ['solid', 'joist', 'waffle', 'hollowCore', 'composite', 'postTensioned', 'onGrade', 'pending'] as const;
export const SLOPE_TYPES = ['stair', 'ramp'] as const;
export type PlateFamily = 'slab' | 'wall' | 'slope';

export const isSlopeType = (type: string | null | undefined): type is 'stair' | 'ramp' => (SLOPE_TYPES as readonly string[]).includes(type ?? '');

/** The plates typed a stair or a ramp (in Specifications): stairs of the building, not slabs, though they keep the slab's data. */
export function slopePlateIds(): Set<number> {
  const out = new Set<number>();
  for (const g of modelStore.model.groups.values()) {
    const d = physicalDataOf(g);
    if (d?.kind === 'slab' && isSlopeType(d.typology)) out.add(g.id);
  }
  return out;
}

/**
 * The families and types a plate lying so can take. A stair or ramp of the building stays one while
 * it turns or has landings; a single straight flight is an inclined plate and takes any slab too.
 */
export function typesFor(tilt: PlateTilt, circulation = false, straight = false): Array<{ family: PlateFamily; types: readonly string[] }> {
  if (circulation && !straight) return [{ family: 'slope', types: SLOPE_TYPES }];
  if (circulation) return [{ family: 'slab', types: SLAB_TYPES }, { family: 'slope', types: SLOPE_TYPES }];
  if (tilt === 'upright') return [{ family: 'wall', types: WALL_TYPES }];
  if (tilt === 'flat') return [{ family: 'slab', types: SLAB_TYPES }];
  return [{ family: 'slab', types: SLAB_TYPES }, { family: 'slope', types: SLOPE_TYPES }];
}

type Shell = { nodes: number[] };
const shellOf = (key: string): Shell | undefined => (key[0] === 'p' ? modelStore.plates.get(Number(key.slice(1))) : modelStore.quads.get(Number(key.slice(1))));

/** How far from flat a set of shells lies, as the cosine of their mean normal with the vertical. */
function verticalCosine(shells: readonly Shell[]): number | null {
  let nx = 0, ny = 0, nz = 0;
  for (const s of shells) {
    const p = s.nodes.map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    let x = 0, y = 0, z = 0;
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]!; const az = a.z ?? 0, bz = b.z ?? 0; x += (a.y - b.y) * (az + bz); y += (az - bz) * (a.x + b.x); z += (a.x - b.x) * (a.y + b.y); });
    // Each shell's normal turned up, so shells drawn either way round add up.
    const sg = z < 0 || (Math.abs(z) < 1e-12 && (x < 0 || (Math.abs(x) < 1e-12 && y < 0))) ? -1 : 1;
    nx += sg * x; ny += sg * y; nz += sg * z;
  }
  const L = Math.hypot(nx, ny, nz);
  return L > 1e-12 ? Math.abs(nz) / L : null;
}

/** Flat within 3°, upright beyond 60° (a stair's 30° to 40° is inclined). */
export function tiltOfCosine(c: number | null): PlateTilt {
  if (c === null) return 'upright';
  return c >= Math.cos((3 * Math.PI) / 180) ? 'flat' : c > Math.cos((60 * Math.PI) / 180) ? 'inclined' : 'upright';
}

function groupShells(id: number): Shell[] {
  const g = modelStore.model.groups.get(id);
  const shells = [...(g?.members.quads ?? []).map((q) => modelStore.quads.get(q)), ...(g?.members.plates ?? []).map((p) => modelStore.plates.get(p))].filter((s): s is NonNullable<typeof s> => !!s);
  if (shells.length) return shells;
  const outline = (g?.members.nodes ?? []).slice(0, ((g?.data as { surface?: { loops?: number[] } } | undefined)?.surface?.loops ?? [0])[0]);
  return outline.length >= 3 ? [{ nodes: outline }] : [];
}

export function tiltOfGroup(id: number): PlateTilt {
  const kind = physicalDataOf(modelStore.model.groups.get(id)!)?.kind;
  const shells = groupShells(id);
  if (!shells.length) return kind === 'wall' ? 'upright' : 'flat';
  return tiltOfCosine(verticalCosine(shells));
}

/** An inclined plate's stair or ramp: the riser of its steps (a stair's), the live load on its plan, and the loads put for them. */
export interface SlopeState { riser: number; live: number; defs?: number[] }
export const DEFAULT_SLOPE: SlopeState = { riser: 0.175, live: 3 };

export type PlateElement =
  | { family: 'slab'; id: number; name: string; type: string; tilt: PlateTilt; s: SlabState }
  | { family: 'wall'; id: number; name: string; type: string; tilt: PlateTilt; w: WallState }
  | { family: 'slope'; id: number; name: string; type: 'stair' | 'ramp'; tilt: PlateTilt; slope: SlopeState; s: SlabState | null }
  | { family: 'circulation'; id: number; name: string; type: 'stair' | 'ramp'; tilt: PlateTilt; circulation: StoredCirculation; waist: number; straight: boolean }
  | { family: 'loose'; id: -1; name: string; type: null; tilt: PlateTilt; keys: string[] }
  /** A plate whose kind does not suit how it lies (a plate drawn steeper than a slab's 30°, read as a wall), or a wall not meshed yet. */
  | { family: 'plate'; id: number; name: string; type: string | null; tilt: PlateTilt };

/** The plates the selection holds, whole, each once; the shells that are no element together, by how they lie. */
export function plateElements(plates: Iterable<number>, shells: Iterable<string>): PlateElement[] {
  const ids = new Set<number>(plates);
  const loose: string[] = [];
  for (const k of shells) {
    const id = plateOfShell(k) ?? physicalOfShell(k);
    if (id !== null) ids.add(id); else loose.push(k);
  }
  const out: PlateElement[] = [];
  const circ = new Map(storedCirculations().map((c) => [c.id, c]));
  for (const id of ids) {
    const g = modelStore.model.groups.get(id);
    const d = g ? physicalDataOf(g) : null;
    if (!g || !d) continue;
    const tilt = tiltOfGroup(id);
    const c = circ.get(id);
    if (c) {
      const q = c.quads[0] !== undefined ? modelStore.quads.get(c.quads[0]) : undefined;
      out.push({ family: 'circulation', id, name: g.name, type: c.kind, tilt, circulation: c.circulation, waist: q?.thickness ?? c.circulation.asLoads?.waist ?? 0.15, straight: c.layout.flights.length === 1 && !c.layout.landings.length });
    } else if (d.kind === 'wall') {
      const w = tilt === 'upright' ? wallState(id) : null;
      out.push(w ? { family: 'wall', id, name: g.name, type: w.typology, tilt, w } : { family: 'plate', id, name: g.name, type: d.typology ?? null, tilt });
    } else if (d.kind === 'slab') {
      const s = slabState(id);
      const ty = d.typology ?? 'solid';
      if (ty === 'stair' || ty === 'ramp') out.push({ family: 'slope', id, name: g.name, type: ty, tilt, slope: { ...DEFAULT_SLOPE, ...((g.data as { slope?: SlopeState }).slope ?? {}) }, s });
      else if (s) out.push({ family: 'slab', id, name: g.name, type: s.typology, tilt, s });
    }
  }
  const byTilt = new Map<PlateTilt, string[]>();
  for (const k of loose) {
    const s = shellOf(k);
    if (!s) continue;
    const tl = tiltOfCosine(verticalCosine([s]));
    byTilt.set(tl, [...(byTilt.get(tl) ?? []), k]);
  }
  for (const [tilt, keys] of byTilt) out.push({ family: 'loose', id: -1, name: '', type: null, tilt, keys });
  return out;
}

/** A plate given another type of the ones it takes; why not, or null. One undo step. */
export function setPlateType(el: PlateElement, type: string): string | null {
  if (el.family === 'loose') return adoptShells(el.keys, type) ? null : 'shells';
  if (el.family === 'circulation' && !isSlopeType(type)) return el.straight ? circulationToSlab(el, type) : 'tilt';
  if (el.family === 'circulation') {
    const kinds = (el.circulation.path.slice(1)).map(() => (type === 'ramp' ? 'ramp' as const : 'stairs' as const));
    return editCirculation(el.id, { kinds }, 1) === null ? 'circulation' : null;
  }
  if ((WALL_TYPES as readonly string[]).includes(type)) return (el.family === 'wall' || el.family === 'plate') && el.tilt === 'upright' ? editWallSystem(el.id, { typology: type }) : 'tilt';
  if (!typesFor(el.tilt).some((f) => f.types.includes(type))) return 'tilt';
  let why: string | null = null;
  modelStore.batch(() => {
    patchGroupData(el.id, { kind: 'slab' });
    if ((SLOPE_TYPES as readonly string[]).includes(type)) {
      if (el.family === 'slab') seatSlabSystem(el.id, 'solid', el.s.ribs, el.s.angle);
      if (el.family === 'wall' || el.family === 'plate') patchGroupData(el.id, { masonry: undefined });
      patchGroupData(el.id, { typology: type });
      seatSlope(el.id, type as 'stair' | 'ramp', el.family === 'slope' ? el.slope : DEFAULT_SLOPE);
      return;
    }
    if (el.family === 'slope') { clearSlope(el.id); patchGroupData(el.id, { slope: undefined }); }
    if (el.family === 'wall' || el.family === 'plate') patchGroupData(el.id, { typology: 'solid', masonry: undefined });
    if (!editSlab(el.id, { typology: type })) why = 'slab';
  });
  return why;
}

/**
 * A straight stair or ramp of the building made an inclined slab of `type`: one plate over its flight,
 * with its waist as thickness and its material, in place of the stair and its loads. The new plate's
 * id, or why not.
 */
function circulationToSlab(el: Extract<PlateElement, { family: 'circulation' }>, type: string): string | null {
  const c = storedCirculations().find((x) => x.id === el.id);
  const f = c?.layout.flights[0];
  if (!c || !f) return 'circulation';
  const first = c.quads[0] !== undefined ? modelStore.quads.get(c.quads[0]) : undefined;
  const materialId = first?.materialId ?? 1;
  let why: string | null = null;
  modelStore.batch(() => {
    const corners = flightCorners3(f, c.circulation.width);
    if (!deleteCirculation(el.id)) { why = 'circulation'; return; }
    const at = (p: { x: number; y: number; z: number }) => [...modelStore.nodes.values()].find((n) => Math.hypot(n.x - p.x, n.y - p.y, (n.z ?? 0) - p.z) < 1e-6)?.id ?? modelStore.addNode(p.x, p.y, p.z);
    const made = createPlate({ outline: corners.map(at), materialId, thickness: el.waist });
    const id = (made as { id?: number }).id;
    const plate = id !== undefined ? plateElements([id], [])[0] : undefined;
    if (!plate) { why = 'circulation'; return; }
    if (plate.type !== type) why = setPlateType(plate, type);
    if (why === null) selectPhysical([id!]);
  });
  return why;
}

/** A plate typed a stair or ramp deleted, with the loads its steps and its live load put. */
export function deleteSlopePlate(id: number): boolean {
  const g = physicalGroups().find((x) => x.id === id);
  if (!g) return false;
  modelStore.batch(() => { clearSlope(id); deleteElements([g]); });
  return true;
}

function clearSlope(id: number) {
  const s = (modelStore.model.groups.get(id)?.data as { slope?: SlopeState } | undefined)?.slope;
  for (const d of s?.defs ?? []) if (modelStore.model.groups.has(d)) removeFloorLoadDef(d);
}

/**
 * An inclined plate's stair or ramp: a stair's steps weigh γ·r/2 per m² of plan on the dead case (γ
 * its shells' material, r the riser), and either takes its live load per m² of plan on the live
 * case. Put again from scratch.
 */
export function seatSlope(id: number, type: 'stair' | 'ramp', slope: SlopeState): void {
  const g = modelStore.model.groups.get(id);
  if (!g) return;
  modelStore.batch(() => {
    clearSlope(id);
    const defs: number[] = [];
    const first = (g.members.quads ?? [])[0];
    const surface = (g.data as { surface?: { materialId?: number } } | undefined)?.surface;
    const rho = modelStore.materials.get(surface?.materialId ?? (first !== undefined ? modelStore.quads.get(first)?.materialId ?? 1 : 1))?.rho ?? 25;
    const dead = deadCaseId(), live = liveCaseId();
    const add = (caseId: number | null, q: number, tag: string) => {
      if (caseId === null || !(q > 0)) return;
      defs.push(addFloorLoadDef(`${g.name} · ${tag}`, { caseId, q, target: { by: 'group', groupId: id }, distribution: 'slab', perPlanArea: true } as FloorLoadDef));
    };
    if (type === 'stair') add(dead, rho * slope.riser / 2, 'g');
    add(live, slope.live, 'q');
    patchGroupData(id, { slope: { riser: slope.riser, live: slope.live, defs } });
  });
}

/** An inclined plate's riser or live load changed; false for a value out of range. */
export function editSlope(id: number, patch: Partial<Pick<SlopeState, 'riser' | 'live'>>): boolean {
  const g = modelStore.model.groups.get(id);
  const d = g?.data as { typology?: string; slope?: SlopeState } | undefined;
  if (!g || (d?.typology !== 'stair' && d?.typology !== 'ramp')) return false;
  const next = { ...DEFAULT_SLOPE, ...(d.slope ?? {}), ...patch };
  if (!(next.riser > 0.05 && next.riser < 0.3) || !(next.live >= 0)) return false;
  seatSlope(id, d.typology, next);
  return true;
}

/**
 * Shells that are no element made elements of `type`: each set that touches and lies alike one
 * slab or wall of its own. The groups made, or none when the type does not suit how they lie.
 */
export function adoptShells(keys: readonly string[], type: string): number[] {
  const shells = keys.map((k) => ({ k, s: shellOf(k) })).filter((x): x is { k: string; s: Shell } => !!x.s);
  const tiltOf = new Map(shells.map((x) => [x.k, tiltOfCosine(verticalCosine([x.s]))]));
  // Shells that share a node and lie alike, by union-find.
  const parent = new Map(shells.map((x) => [x.k, x.k]));
  const find = (k: string): string => { let r = k; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(k, r); return r; };
  const byNode = new Map<number, string>();
  for (const x of shells) for (const n of x.s.nodes) {
    const o = byNode.get(n);
    if (o !== undefined && tiltOf.get(o) === tiltOf.get(x.k)) parent.set(find(x.k), find(o)); else if (o === undefined) byNode.set(n, x.k);
  }
  const sets = new Map<string, string[]>();
  for (const x of shells) sets.set(find(x.k), [...(sets.get(find(x.k)) ?? []), x.k]);
  const made: number[] = [];
  modelStore.batch(() => {
    for (const set of sets.values()) {
      const tilt = tiltOf.get(set[0]!)!;
      if (!typesFor(tilt).some((f) => f.types.includes(type))) continue;
      const wall = tilt === 'upright';
      const members = { quads: set.filter((k) => k[0] === 'q').map((k) => Number(k.slice(1))), plates: set.filter((k) => k[0] === 'p').map((k) => Number(k.slice(1))) };
      const id = declare(nextName(wall ? 'M' : 'L')(), members, { kind: wall ? 'wall' : 'slab', provenance: 'declared', typology: wall ? 'concrete' : 'solid' });
      made.push(id);
      const el = plateElements([id], [])[0];
      if (el && el.type !== type) setPlateType(el, type);
    }
  });
  return made;
}


/** A plate's slope from the horizontal, radians. */
export function slopeOfGroup(id: number): number {
  const c = verticalCosine(groupShells(id));
  return c === null ? Math.PI / 2 : Math.acos(Math.min(1, c));
}
