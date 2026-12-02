/**
 * Editing the building's elements after they are drawn, from the lists of the Building panel: a
 * name, and the same properties the drawing asks for, for each kind. Every edit is one undo step
 * and goes through the model as the members', plates' and specifications' panels do, so they show
 * it too: a column's pieces take their section and material, a beam is placed again and fitted to
 * the slabs along it, a slab takes its type as the drawing gives it, a stair is laid out again.
 */
import { modelStore } from '../../store/model.svelte';
import { physicalGroups } from '../../store/physical';
import { plateEntry } from '../../store/physical-plates';
import { DEFAULT_RIBS, type Ribs } from './slab-systems';
import { HOLLOW_CORE_WIDTH } from './slab-catalogue';
import { angleAxis, spanAngleOf } from './slab-span';
import { assignType, beamFitOnSlabs, beamShape, fitBeam, replaceBeam, slabsAlongLine } from './edit-physical';
import { beamAxisZ } from './typology-defaults';
import { compositeSection, sectionForProfile, type CompositeKind } from './catalogue-section';
import { resizeColumnPiece } from './draw-on-plan';
import { columnPieces } from './column-range';
import { slabOutlines } from './slab-outlines';
import { patchGroupData } from './declare';
import { layoutCirculation, type CirculationSpec } from './circulation';
import { deleteCirculation, placeCirculation, placeCirculationAsLoads, storedCirculations } from './circulation-on-plan';
import type { LandingRest } from './landing-rest';

const physical = (id: number) => physicalGroups().find((g) => g.id === id) ?? null;

/** The groups an element is: a wall is one group per storey under one name. */
function sameElement(id: number): number[] {
  const g = physical(id);
  if (!g) return [];
  if (g.physical.kind !== 'wall') return [g.id];
  return physicalGroups().filter((x) => x.physical.kind === 'wall' && x.name === g.name).map((x) => x.id);
}

/** Rename an element (every storey of a wall); refused when empty or another element has the name. */
export function renameElement(id: number, name: string): 'empty' | 'taken' | null {
  const next = name.trim();
  if (!next) return 'empty';
  const mine = new Set(sameElement(id));
  if (!mine.size && !modelStore.model.groups.has(id)) return 'empty';
  if (physicalGroups().some((g) => g.name === next && !mine.has(g.id))) return 'taken';
  modelStore.batch(() => { for (const gid of mine.size ? mine : [id]) modelStore.renameGroup(gid, next); });
  return null;
}

export interface ColumnEdit {
  typology?: string;
  materialId?: number;
  /** A steel column's profile. */
  profile?: string;
  /** A composite column's kind and steel profile, cased in its concrete of the column's size. */
  composite?: { kind: CompositeKind; profile: string; concreteId: number };
}

/**
 * A column's typology and material, piece by piece: a concrete or timber one keeps each piece's
 * width and depth as a rectangle from its fixed point, a steel one takes the profile, a composite one
 * its steel profile in the concrete of the piece's size. False when a profile is missing or unknown.
 */
export function editColumn(id: number, c: ColumnEdit): boolean {
  const g = physical(id);
  if (!g || g.physical.kind !== 'column') return false;
  const typology = c.typology ?? g.physical.typology ?? 'concrete';
  const pieces = columnPieces(id);
  const fixedPoint = (g.physical.fixedPoint ?? [0, 0]) as [number, number];
  const steelId = typology === 'steel' ? sectionForProfile(c.profile ?? '') : null;
  if (typology === 'steel' && steelId === null) return false;
  if (typology === 'composite' && !c.composite) return false;
  let ok = true;
  modelStore.batch(() => {
    for (const p of pieces) {
      const e = modelStore.elements.get(p.id);
      if (!e) continue;
      const sec = modelStore.sections.get(e.sectionId);
      const b = sec?.b ?? 0.3, h = sec?.h ?? 0.3;
      if (typology === 'steel') modelStore.updateElement(p.id, { sectionId: steelId! } as never);
      else if (typology === 'composite') {
        const sid = compositeSection({ ...c.composite!, b, h });
        if (sid === null) { ok = false; continue; }
        modelStore.updateElement(p.id, { sectionId: sid } as never);
      } else if (c.typology !== undefined && c.typology !== g.physical.typology) resizeColumnPiece(p.id, b, h, fixedPoint);
      if (c.materialId !== undefined) modelStore.updateElement(p.id, { materialId: c.materialId } as never);
    }
    patchGroupData(id, { typology });
  });
  return ok;
}

export interface BeamEdit { typology?: string; width?: number; height?: number; profile?: string; materialId?: number }

/**
 * A beam placed again with another typology, size, profile or material, then fitted to the slabs
 * along it; its name and released ends kept. The new group's id, or null when it could not be.
 */
export function editBeam(id: number, c: BeamEdit): number | null {
  const g = physical(id);
  const sh = g ? beamShape(g) : null;
  if (!g || !sh) return null;
  const typology = c.typology ?? sh.typology ?? 'dropped';
  const sides = slabsAlongLine(sh.a, sh.b, sh.width, sh.z);
  const t = sides[0]?.depth ?? 0.15;
  const sectionId = typology === 'steel' ? sectionForProfile(c.profile ?? modelStore.sections.get(sh.sectionId)?.name ?? '') : null;
  if (typology === 'steel' && sectionId === null) return null;
  const height = sectionId !== null ? modelStore.sections.get(sectionId)?.h ?? sh.height : c.height ?? sh.height;
  const width = c.width ?? sh.width;
  const fit = beamFitOnSlabs(typology, height, sides);
  let out: number | null = null;
  modelStore.batch(() => {
    out = replaceBeam(g, {
      typology, height: fit?.height ?? height, axisZ: fit?.axisZ ?? beamAxisZ(typology, height, t),
      ...(c.materialId !== undefined ? { materialId: c.materialId } : {}),
      ...(sectionId !== null ? { sectionId } : { rect: true, width }),
    });
    if (out !== null) out = fitBeam(out) ?? out;
  });
  return out;
}

export interface SlabState {
  typology: string; thickness: number; ribs: Ribs;
  /** The axis nearer `angle`; given alone in an edit, it sets the angle to that axis. */
  direction: 'x' | 'y';
  /** The direction the joists, planks or deck ribs run, degrees from X; a waffle's first family of ribs. */
  angle: number;
  rise: number; deck?: string; subgrade?: number; materialId: number;
  /** A hollow-core plank's width, m. */
  plankWidth: number;
}

/** What a slab is now, as the drawing asks for it: its type, its depth or ribs, rise, deck, soil. */
export function slabState(id: number): SlabState | null {
  const g = physical(id);
  const o = slabOutlines().find((x) => x.id === id);
  if (!g || !o) return null;
  const d = (g.data ?? {}) as { ribs?: Ribs & { direction?: 'x' | 'y' }; precast?: { depth: number; deck?: string; width?: number }; subgrade?: number };
  const first = (g.members.quads ?? [])[0];
  const materialId = plateEntry(id)?.surface.materialId ?? (first !== undefined ? modelStore.quads.get(first)?.materialId : undefined) ?? 1;
  const { direction: _axis, loadId: _load, ...ribs } = (d.ribs ?? { ...DEFAULT_RIBS }) as Ribs & { direction?: 'x' | 'y'; loadId?: number };
  const angle = spanAngleOf(g.data) ?? 0;
  return {
    typology: g.physical.typology ?? 'solid', thickness: d.precast?.depth ?? o.thickness, ribs: { ...DEFAULT_RIBS, ...ribs },
    direction: angleAxis(angle), angle, rise: o.rise, materialId, plankWidth: d.precast?.width ?? HOLLOW_CORE_WIDTH,
    ...(d.precast?.deck ? { deck: d.precast.deck } : {}), ...(d.subgrade ? { subgrade: d.subgrade } : {}),
  };
}

/** A slab's type, depth, ribs, direction, rise, deck or soil changed, as the drawing gives them; the beams along it fitted again. */
export function editSlab(id: number, patch: Partial<SlabState>): boolean {
  const g = physical(id);
  const now = slabState(id);
  if (!g || !now) return false;
  const angle = patch.angle ?? (patch.direction ? (patch.direction === 'x' ? 0 : 90) : now.angle);
  return assignType([g], null, { ...now, ...patch, direction: angle }) > 0;
}

export interface WallEdit { typology?: string; thickness?: number; materialId?: number }

/** A wall's typology, thickness or material, on every storey and every shell of it. */
export function editWall(id: number, c: WallEdit): boolean {
  const ids = sameElement(id);
  if (!ids.length || physical(id)?.physical.kind !== 'wall') return false;
  if (c.thickness !== undefined && !(c.thickness >= 0.05)) return false;
  modelStore.batch(() => {
    for (const gid of ids) {
      for (const q of modelStore.model.groups.get(gid)?.members.quads ?? []) {
        modelStore.updateQuad(q, { ...(c.thickness !== undefined ? { thickness: c.thickness } : {}), ...(c.materialId !== undefined ? { materialId: c.materialId } : {}) });
      }
      if (c.typology) patchGroupData(gid, { typology: c.typology });
    }
  });
  return true;
}

/** A wall's thickness, from its shells. */
export function wallThickness(id: number): number | undefined {
  const q = (physical(id)?.members.quads ?? [])[0];
  return q !== undefined ? modelStore.quads.get(q)?.thickness : undefined;
}

export interface CirculationEdit {
  width?: number; riserTarget?: number; maxSlope?: number; firstRiser?: number | null; lastRiser?: number | null;
  waist?: number; live?: number; asLoads?: boolean; materialId?: number;
  /** What its landings rest on (`landing-rest.ts`). */
  landing?: LandingRest;
}

/**
 * A stair or ramp laid out again with what changed, from the walking line it was drawn with, and
 * placed as before (or now as loads, or as plates), under its name; one undo step. The new group's
 * id, or null when the layout has no flight.
 */
export function editCirculation(id: number, c: CirculationEdit, fallbackMaterial: number): number | null {
  const st = storedCirculations().find((s) => s.id === id);
  const name = modelStore.model.groups.get(id)?.name;
  if (!st || !name) return null;
  const s = st.circulation;
  const firstQuad = st.quads[0] !== undefined ? modelStore.quads.get(st.quads[0]) : undefined;
  const spec: CirculationSpec = {
    path: s.path, kinds: s.kinds ?? [], width: c.width ?? s.width, zFrom: s.zFrom, zTo: s.zTo,
    riserTarget: c.riserTarget ?? s.riserTarget ?? 0.175, maxSlope: c.maxSlope ?? s.maxSlope ?? 0.08,
    ...(s.risers ? { risers: s.risers } : {}),
  };
  const first = c.firstRiser === undefined ? s.firstRiser : c.firstRiser ?? undefined;
  const last = c.lastRiser === undefined ? s.lastRiser : c.lastRiser ?? undefined;
  if (first !== undefined) spec.firstRiser = first;
  if (last !== undefined) spec.lastRiser = last;
  const layout = layoutCirculation(spec);
  if (!layout.flights.length) return null;
  const waist = c.waist ?? firstQuad?.thickness ?? s.asLoads?.waist ?? 0.15;
  const materialId = c.materialId ?? firstQuad?.materialId ?? fallbackMaterial;
  const asLoads = c.asLoads ?? !!s.asLoads;
  let out: number | null = null;
  modelStore.batch(() => {
    deleteCirculation(id);
    const r = asLoads
      ? placeCirculationAsLoads(spec, layout, { materialId, waist, live: c.live ?? s.asLoads?.live ?? 3 })
      : placeCirculation(spec, layout, { materialId, waist, landing: c.landing ?? s.landing ?? 'free', live: c.live ?? s.live ?? s.asLoads?.live ?? 3 });
    if (r.groupId === undefined) return;
    modelStore.renameGroup(r.groupId, name);
    out = r.groupId;
  });
  return out;
}
