/**
 * What a wall is built as, and what the analysis makes of it. A concrete or basement wall, and a
 * load-bearing masonry one, are shells: the masonry's of its own material (`masonry-units.ts`) and
 * designed by INPRES-CIRSOC 103 (`store/masonry-infill.ts`). An infill and a partition carry nothing:
 * their shells go, their weight is a line load on the beam or the slab under them (none on the
 * ground), and an infill stiffens each frame bay it fills by its equivalent struts. Changed back,
 * the wall is meshed again on its line. One undo step for every storey of the wall.
 */
import { modelStore } from '../../store/model.svelte';
import { t } from '../../i18n';
import { addFloorLoadDef, removeFloorLoadDef, removeLoadZone } from '../../store/defined-loads';
import { deadCaseId, createUseZone } from '../../store/use-zones';
import { plateEntry, setPlateProperties, clearPlateMesh } from '../../store/physical-plates';
import { physicalGroups } from '../../store/physical';
import { saveEntry, removeEntry, specialElements } from '../../store/special-elements';
import { defaultMasonryChoice, placeInfillStruts, removeInfillStruts, setMasonryChoice } from '../../store/masonry-infill';
import { supportWallBase } from '../foundation/generate';
import { mergeCollinear } from '../edit/merge-collinear';
import { patchGroupData } from './declare';
import { framesLevel, type P2 } from './draw-on-plan';
import { REACH_M } from './plan-supports';
import { slabOutlines } from './slab-outlines';
import { insidePolygon } from './slab-panels';
import { beamCover, dropUnusedNodes, loadOnBeam } from './circulation-on-plan';
import { meshStorey, setWallOpenings, tieEnds, wallStorey, type WallStorey } from './wall-on-plan';
import { familyOfMaterial } from './typology-defaults';
import { DEFAULT_MASONRY, masonryGamma, masonryMaterialId, masonryModulus, type WallMasonry } from './masonry-units';
import type { FloorLoadDef } from '../loads/floor-definitions';
import { openingsFit, type WallOpening } from './build-on-grid';

export const WALL_TYPES = ['concrete', 'masonry', 'infill', 'partition', 'basement'] as const;
export const MASONRY_WALLS: ReadonlySet<string> = new Set(['masonry', 'infill', 'partition']);
/** The wall types that carry nothing: only their weight goes into the model. */
export const CARRIED_WALLS: ReadonlySet<string> = new Set(['infill', 'partition']);

/** A wall carried as a load: its line and size, whether its base was held, and what was put for it. */
export interface CarriedWall {
  a: P2; b: P2; z0: number; z1: number; thickness: number; materialId: number; mesh: number; held: boolean;
  /** The line load, kN/m, and where it went. */
  w: number; on: 'beam' | 'slab' | 'ground';
  loads: number[]; defs: number[]; zones: number[]; infills: string[];
}

type WallData = { kind?: string; typology?: string; masonry?: WallMasonry; concreteMaterial?: number; carried?: CarriedWall; openings?: WallOpening[]; surface?: unknown; levelFrom?: string; levelTo?: string };
const dataOf = (id: number) => (modelStore.model.groups.get(id)?.data ?? {}) as WallData;

/** The groups of one wall: a wall is one group per storey under one name. */
export function wallGroups(id: number): number[] {
  const g = modelStore.model.groups.get(id);
  if (!g || dataOf(id).kind !== 'wall') return [];
  return physicalGroups().filter((x) => x.physical.kind === 'wall' && x.name === g.name).map((x) => x.id);
}

/** A storey's line and size, from its shells or, carried as a load, as it was. */
export function wallLine(id: number): WallStorey | null {
  const c = dataOf(id).carried;
  if (c) return { a: c.a, b: c.b, z0: c.z0, z1: c.z1, thickness: c.thickness, materialId: c.materialId, length: Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y), mesh: c.mesh };
  return wallStorey(id);
}

export interface WallState { typology: string; thickness: number; materialId: number; masonry: WallMasonry; carried?: { w: number; on: CarriedWall['on'] } }

export function wallState(id: number): WallState | null {
  const d = dataOf(id), line = wallLine(id);
  if (d.kind !== 'wall' || !line) return null;
  return {
    typology: d.typology ?? 'concrete', thickness: line.thickness, materialId: line.materialId, masonry: { ...DEFAULT_MASONRY, ...(d.masonry ?? {}) },
    ...(d.carried ? { carried: { w: d.carried.w, on: d.carried.on } } : {}),
  };
}

export interface WallSystemEdit { typology?: string; thickness?: number; materialId?: number; masonry?: Partial<WallMasonry> }

/**
 * A wall's type, thickness, material or masonry changed on every storey. False when a value is out
 * of range or a storey could not take it (a partition over nothing, a wall that cannot be meshed
 * again); then nothing changed.
 */
export function editWallSystem(id: number, c: WallSystemEdit): string | null {
  const ids = wallGroups(id);
  if (!ids.length) return 'wall';
  if (c.thickness !== undefined && !(c.thickness >= 0.05)) return 'thickness';
  for (const gid of ids) {
    const typology = c.typology ?? dataOf(gid).typology ?? 'concrete';
    const line = wallLine(gid);
    if (!line) return 'wall';
    if (CARRIED_WALLS.has(typology)) {
      if (deadCaseId() === null) return 'noDeadCase';
      if (!carrierUnder(line)) return 'noSupport';
    }
  }
  let refused: string | null = null;
  modelStore.batch(() => { for (const gid of ids) refused ??= editStorey(gid, c); });
  return refused;
}

/** What carries a wall's weight: beams along all its base, else the slab under it, else the ground at the lowest level; null when nothing takes all of it. */
export function carrierUnder(line: WallStorey): CarriedWall['on'] | null {
  const levels = [...(modelStore.grid?.levels ?? []).map((l) => l.z), ...[...modelStore.nodes.values()].map((n) => n.z ?? 0)];
  if (!levels.length || Math.abs(line.z0 - Math.min(...levels)) < 1e-6) return 'ground';
  if (beamCover({ a: line.a, b: line.b }, line.z0) >= 1 - 1e-3) return 'beam';
  const mid = { x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 };
  return slabOutlines().some((s) => Math.abs(s.z - line.z0) < 1e-6 && insidePolygon(mid, s.pts)) ? 'slab' : null;
}

function editStorey(gid: number, c: WallSystemEdit): string | null {
  const d = dataOf(gid), now = wallState(gid);
  if (!now) return 'wall';
  const typology = c.typology ?? now.typology;
  const masonry: WallMasonry = { ...now.masonry, ...(c.masonry ?? {}) };
  const thickness = c.thickness ?? now.thickness;
  const masonryNow = MASONRY_WALLS.has(typology);
  let materialId = c.materialId ?? now.materialId;
  const wasMasonry = MASONRY_WALLS.has(now.typology);
  if (masonryNow && c.materialId === undefined) materialId = masonryMaterialId(masonry, tMasonry(masonry));
  else if (!masonryNow && wasMasonry && c.materialId === undefined) materialId = d.concreteMaterial ?? concreteMaterial(now.materialId);
  if (masonryNow && !wasMasonry) patchGroupData(gid, { concreteMaterial: now.materialId });
  if (d.carried) uncarry(gid);
  if (CARRIED_WALLS.has(typology)) {
    const why = carry(gid, { thickness, materialId, typology, masonry });
    if (why) return why;
  } else {
    const ok = d.carried ? remesh(gid, { thickness, materialId }) : setShells(gid, { thickness, materialId });
    if (!ok) return 'mesh';
  }
  patchGroupData(gid, { typology, masonry: MASONRY_WALLS.has(typology) ? masonry : undefined });
  const key = `W${gid}`;
  const choice = specialElements().masonry?.[key];
  if (typology === 'masonry') {
    const unit = masonryUnitOf(masonry);
    setMasonryChoice(key, choice ? { ...choice, kind: masonry.kind, unit, mortar: masonry.mortar } : defaultMasonryChoice(masonry.kind, unit, masonry.mortar));
  } else if (choice) setMasonryChoice(key, null);
  return null;
}

const masonryUnitOf = (m: WallMasonry) => (m.unit === 'hollowCeramicLight' ? 'hollowCeramic' : m.unit);
const tMasonry = (m: WallMasonry) => `${t(`wall.unit.${m.unit}`)} · ${t('wall.mortar')} ${m.mortar}`;

function concreteMaterial(current: number): number {
  const m = modelStore.materials.get(current);
  if (m && familyOfMaterial(m) === 'concrete') return current;
  return [...modelStore.materials.values()].find((x) => familyOfMaterial(x) === 'concrete')?.id ?? current;
}

function setShells(gid: number, o: { thickness: number; materialId: number }): boolean {
  if (plateEntry(gid)) { setPlateProperties(gid, o); return true; }
  for (const q of modelStore.model.groups.get(gid)?.members.quads ?? []) modelStore.updateQuad(q, o);
  for (const q of modelStore.model.groups.get(gid)?.members.plates ?? []) modelStore.updatePlate(q, o);
  return true;
}

/** The nodes no element, shell, group or support's other use keeps; removed with their supports. */
function dropOrphans(nodes: Iterable<number>) {
  const used = new Set<number>();
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
  for (const q of modelStore.plates.values()) for (const n of q.nodes) used.add(n);
  for (const g of modelStore.model.groups.values()) for (const n of g.members.nodes ?? []) used.add(n);
  for (const k of modelStore.constraints) {
    if ('masterNode' in k) used.add(k.masterNode);
  }
  for (const n of nodes) {
    if (used.has(n) || !modelStore.nodes.has(n)) continue;
    for (const [sid, s] of modelStore.supports) if (s.nodeId === n) modelStore.removeSupport(sid);
    for (let i = modelStore.constraints.length - 1; i >= 0; i--) {
      const k = modelStore.constraints[i]!;
      if (('slaveNode' in k && k.slaveNode === n) || ('slaveNodes' in k && k.slaveNodes.includes(n))) modelStore.removeConstraint(i);
    }
    modelStore.removeNode(n);
  }
}

/** The clear height under the slab above the wall's middle, m. */
function clearHeight(line: WallStorey): number {
  const mid = { x: (line.a.x + line.b.x) / 2, y: (line.a.y + line.b.y) / 2 };
  const above = slabOutlines().find((s) => Math.abs(s.z - line.z1) < 0.05 && insidePolygon(mid, s.pts));
  return Math.max(0, line.z1 - line.z0 - (above?.depth ?? 0));
}

/** The line load of a wall's weight, kN/m: γ·t times its clear face less its openings, over its length. */
export function wallWeightPerMetre(line: WallStorey, thickness: number, gamma: number, openings: readonly WallOpening[] = []): number {
  const L = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
  if (L < 1e-6) return 0;
  const H = clearHeight(line);
  const holes = openings.reduce((s, o) => s + o.width * Math.min(o.height, Math.max(0, H - o.sill)), 0);
  return gamma * thickness * Math.max(0, L * H - holes) / L;
}

/** Take the wall's shells out and put its weight on what carries it; why not, or null. */
function carry(gid: number, o: { thickness: number; materialId: number; typology: string; masonry: WallMasonry }): string | null {
  const line = wallLine(gid);
  const g = modelStore.model.groups.get(gid);
  if (!line || !g) return 'wall';
  const dead = deadCaseId();
  if (dead === null) return 'noDeadCase';
  const w = wallWeightPerMetre(line, o.thickness, masonryGamma(o.masonry), dataOf(gid).openings);
  const on = carrierUnder(line);
  if (!on) return 'noSupport';
  const L = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
  const out: CarriedWall = { ...line, thickness: o.thickness, materialId: o.materialId, held: false, w, on, loads: [], defs: [], zones: [], infills: [] };
  const nodes = new Set<number>();
  for (const q of g.members.quads ?? []) for (const n of modelStore.quads.get(q)?.nodes ?? []) nodes.add(n);
  for (const q of g.members.plates ?? []) for (const n of modelStore.plates.get(q)?.nodes ?? []) nodes.add(n);
  out.held = [...nodes].some((n) => Math.abs((modelStore.nodes.get(n)?.z ?? 0) - line.z0) < 1e-6 && [...modelStore.supports.values()].some((s) => s.nodeId === n));
  if (plateEntry(gid)) {
    clearPlateMesh(gid);
    const { surface: _s, ...rest } = dataOf(gid);
    modelStore.setGroupData(gid, rest as Record<string, unknown>);
  }
  const fresh = modelStore.model.groups.get(gid)!;
  for (const q of fresh.members.quads ?? []) if (modelStore.quads.has(q)) modelStore.removeQuad(q);
  for (const q of fresh.members.plates ?? []) if (modelStore.plates.has(q)) modelStore.removePlate(q);
  modelStore.setGroupMembers(gid, { ...fresh.members, quads: [], plates: [], nodes: [] });
  // The columns and beams its mesh cut become whole again, so the bay and its beam are found as drawn.
  mergeCollinear([...modelStore.elements.values()].filter((e) => nodes.has(e.nodeI) || nodes.has(e.nodeJ)).map((e) => e.id));
  dropOrphans(nodes);
  if (on === 'beam' && w > 0) out.loads = loadOnBeam({ a: line.a, b: line.b }, line.z0, [[dead, w]]);
  else if (on === 'slab' && w > 0) {
    const n = { x: -(line.b.y - line.a.y) / L * o.thickness / 2, y: (line.b.x - line.a.x) / L * o.thickness / 2 };
    const strip = [{ x: line.a.x - n.x, y: line.a.y - n.y }, { x: line.b.x - n.x, y: line.b.y - n.y }, { x: line.b.x + n.x, y: line.b.y + n.y }, { x: line.a.x + n.x, y: line.a.y + n.y }];
    const zone = createUseZone(strip, line.z0, `${g.name} · q`);
    if (zone >= 0) {
      const zg = modelStore.model.groups.get(zone);
      if (zg) modelStore.setGroupData(zone, { ...(zg.data ?? {}), internal: true });
      out.zones.push(zone);
      out.defs.push(addFloorLoadDef(`${g.name} · q`, { caseId: dead, q: w / o.thickness, target: { by: 'zone', zoneId: zone }, distribution: 'slab' } as FloorLoadDef));
    }
  }
  if (o.typology === 'infill') out.infills = placeInfills(gid, line, o.thickness, o.masonry);
  patchGroupData(gid, { carried: out });
  return null;
}

/** The loads and struts put for a carried wall taken out; its line kept for `remesh`. */
function uncarry(gid: number) {
  const c = dataOf(gid).carried;
  if (!c) return;
  for (const id of c.loads) modelStore.removeLoad(id);
  for (const id of c.defs) if (modelStore.model.groups.has(id)) removeFloorLoadDef(id);
  const corners = c.zones.flatMap((id) => modelStore.model.groups.get(id)?.members.nodes ?? []);
  for (const id of c.zones) if (modelStore.model.groups.has(id)) removeLoadZone(id);
  dropUnusedNodes(corners);
  for (const id of c.infills) { removeInfillStruts(id); removeEntry('infills', id); }
}

/** A carried wall meshed again on its line, its base held as it was. */
function remesh(gid: number, o: { thickness: number; materialId: number }): boolean {
  const c = dataOf(gid).carried;
  if (!c) return false;
  const r = meshStorey(c.a, c.b, c.z0, c.z1, { thickness: o.thickness, materialId: o.materialId, meshSize: c.mesh, openings: dataOf(gid).openings ?? [] });
  if ('refused' in r) return false;
  const g = modelStore.model.groups.get(gid)!;
  modelStore.setGroupMembers(gid, { ...g.members, quads: r.quads, plates: r.plates });
  patchGroupData(gid, { carried: undefined });
  if (c.held) supportWallBase(gid);
  tieEnds(c.a, c.b, c.z0, c.z1);
  return true;
}

/**
 * The frame bays an infill fills: the columns along its line through its storey, in order, and the
 * beam over each pair. Each gets its struts (`placeInfillStruts`); a bay with no beam over it none.
 */
function placeInfills(gid: number, line: WallStorey, t: number, m: WallMasonry): string[] {
  const L = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
  const u = { x: (line.b.x - line.a.x) / L, y: (line.b.y - line.a.y) / L };
  const along = (p: P2) => (p.x - line.a.x) * u.x + (p.y - line.a.y) * u.y;
  const off = (p: P2) => Math.abs((p.x - line.a.x) * u.y - (p.y - line.a.y) * u.x);
  const zm = (line.z0 + line.z1) / 2;
  const cols: Array<{ id: number; s: number }> = [];
  for (const e of modelStore.elements.values()) {
    const p = modelStore.nodes.get(e.nodeI), q = modelStore.nodes.get(e.nodeJ);
    if (!framesLevel(e) || !p || !q || Math.hypot(q.x - p.x, q.y - p.y) > 1e-6) continue;
    const z0 = Math.min(p.z ?? 0, q.z ?? 0), z1 = Math.max(p.z ?? 0, q.z ?? 0);
    if (Math.abs(z0 - line.z0) > 0.05 || Math.abs(z1 - line.z1) > 0.05 || z0 > zm || z1 < zm) continue;
    const sec = modelStore.sections.get(e.sectionId), half = Math.max(sec?.b ?? 0.3, sec?.h ?? 0.3) / 2;
    const s = along(p);
    if (off(p) > half + t / 2 + 0.05 || s < -REACH_M - half || s > L + REACH_M + half) continue;
    cols.push({ id: e.id, s });
  }
  cols.sort((p, q) => p.s - q.s);
  const g = modelStore.model.groups.get(gid)!;
  const { em, fm } = masonryModulus(m);
  const made: string[] = [];
  for (let k = 0; k + 1 < cols.length; k++) {
    const c0 = cols[k]!, c1 = cols[k + 1]!;
    if (c1.s - c0.s < 0.3) continue;
    const midS = (c0.s + c1.s) / 2;
    const beam = [...modelStore.elements.values()].find((e) => {
      const p = modelStore.nodes.get(e.nodeI), q = modelStore.nodes.get(e.nodeJ);
      if (!framesLevel(e) || !p || !q || Math.abs((p.z ?? 0) - line.z1) > 0.05 || Math.abs((q.z ?? 0) - line.z1) > 0.05) return false;
      if (off(p) > t / 2 + 0.3 || off(q) > t / 2 + 0.3) return false;
      const [s0, s1] = [along(p), along(q)].sort((x, y) => x - y) as [number, number];
      return s0 <= midS && s1 >= midS;
    });
    if (!beam) continue;
    const id = `infill-${gid}-${k}`;
    saveEntry('infills', { id, name: `${g.name}${cols.length > 2 ? `.${k + 1}` : ''}`, columns: [c0.id, c1.id], beam: beam.id, t, em, strength: fm });
    placeInfillStruts(id);
    made.push(id);
  }
  return made;
}

/** A storey's doors and windows: meshed again (`setWallOpenings`), or, carried as a load, its weight put again. Its group, or why not. */
export function setAnyWallOpenings(gid: number, openings: readonly WallOpening[]): number | 'fit' | 'mesh' {
  const d = dataOf(gid);
  if (!d.carried) return setWallOpenings(gid, openings);
  const line = wallLine(gid)!;
  if (!openingsFit(openings, line.length, line.z1 - line.z0)) return 'fit';
  let why: string | null = null;
  modelStore.batch(() => {
    patchGroupData(gid, { openings: openings.length ? openings.map((o) => ({ ...o })) : undefined });
    why = editStorey(gid, {});
  });
  return why ? 'mesh' : gid;
}
