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
import { asLoadsEnds, circulationLive, deleteCirculation, endsCarried, placeCirculation, placeCirculationAsLoads, storedCirculations, type CirculationEnd } from './circulation-on-plan';
import { designsOfStair, designsOfStairIds, markDetached } from '../../store/stair-link';
import type { LandingRest } from './landing-rest';
import { editWallSystem, wallLine, type WallSystemEdit } from './wall-systems';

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

export type WallEdit = WallSystemEdit;

/** A wall's typology, thickness, material or masonry, on every storey (`wall-systems.ts`); why not, or null. */
export function editWall(id: number, c: WallEdit): string | null {
  if (physical(id)?.physical.kind !== 'wall') return 'wall';
  return editWallSystem(id, c);
}

/** A wall's thickness, from its shells or, carried as a load, as it was. */
export function wallThickness(id: number): number | undefined {
  return wallLine(id)?.thickness;
}

export interface CirculationEdit {
  width?: number; riserTarget?: number; maxSlope?: number; firstRiser?: number | null; lastRiser?: number | null;
  waist?: number; live?: number; asLoads?: boolean; materialId?: number;
  /** Each side of its walking line a flight of steps or a ramp. */
  kinds?: CirculationSpec['kinds'];
  /** What its landings rest on (`landing-rest.ts`). */
  landing?: LandingRest;
  /** Meshed with the slab it rests on (`stair-join.ts`). */
  joined?: boolean;
}

/** Why a stair could not be laid out again: it is gone, its layout has no flight, or put as loads an end's reaction would go on nothing (`ends`). */
export type CirculationRefusal = { refused: 'gone' | 'layout' } | { refused: 'transfer'; ends: [CirculationEnd, CirculationEnd] };

/**
 * A stair or ramp laid out again with what changed, from the walking line it was drawn with, and
 * placed as before (or now as loads, or as plates), under its name, every part PRO made a plate of
 * it replaced together; one undo step. It keeps what it was given, its live load above all
 * (`circulationLive`: a stair given 7 kN/m² keeps 7, as plates or as loads), and the desk's stairs
 * designed from its flights follow the new flights. Put as loads from plates only when every end's
 * reaction goes somewhere (`endsCarried`): else nothing changes, and the refusal says which end
 * rests on what. The new group's id, or why not.
 */
export function editCirculationWhy(id: number, c: CirculationEdit, fallbackMaterial: number): { id: number } | CirculationRefusal {
  const st = storedCirculations().find((s) => s.groups.includes(id));
  const name = st ? modelStore.model.groups.get(st.id)?.name : undefined;
  if (!st || !name) return { refused: 'gone' };
  const s = st.circulation;
  const firstQuad = st.quads[0] !== undefined ? modelStore.quads.get(st.quads[0]) : undefined;
  const spec: CirculationSpec = {
    path: s.path, kinds: c.kinds ?? s.kinds ?? [], width: c.width ?? s.width, zFrom: s.zFrom, zTo: s.zTo,
    riserTarget: c.riserTarget ?? s.riserTarget ?? 0.175, maxSlope: c.maxSlope ?? s.maxSlope ?? 0.08,
    ...(s.risers ? { risers: s.risers } : {}), ...(s.landingRun !== undefined ? { landingRun: s.landingRun } : {}),
  };
  const first = c.firstRiser === undefined ? s.firstRiser : c.firstRiser ?? undefined;
  const last = c.lastRiser === undefined ? s.lastRiser : c.lastRiser ?? undefined;
  if (first !== undefined) spec.firstRiser = first;
  if (last !== undefined) spec.lastRiser = last;
  const layout = layoutCirculation(spec);
  if (!layout.flights.length) return { refused: 'layout' };
  const waist = c.waist ?? firstQuad?.thickness ?? s.asLoads?.waist ?? 0.15;
  const materialId = c.materialId ?? firstQuad?.materialId ?? s.asLoads?.materialId ?? fallbackMaterial;
  const asLoads = c.asLoads ?? !!s.asLoads;
  const live = c.live ?? circulationLive(st);
  if (asLoads && !s.asLoads) {
    const ends = asLoadsEnds(spec, layout);
    if (ends && !endsCarried(ends)) return { refused: 'transfer', ends };
  }
  const designs = asLoads ? [] : designsOfStair(s.uid, s, st.quads);
  let out: number | null = null;
  modelStore.batch(() => {
    deleteCirculation(st.id, { keepDesigns: true });
    const r = asLoads
      ? placeCirculationAsLoads(spec, layout, { materialId, waist, live, ...(s.uid ? { uid: s.uid } : {}) })
      : placeCirculation(spec, layout, { materialId, waist, landing: c.landing ?? s.landing ?? 'free', live, joined: c.joined ?? s.joined ?? false, ...(s.uid ? { uid: s.uid } : {}), designs });
    const kept = new Set('stairs' in r ? r.stairs : []);
    // Designs of flights the new layout has not (or of a stair now put as loads) are of no stair any more.
    const left = asLoads ? designsOfStairIds(s.uid, st.quads) : designs.filter((d): d is NonNullable<typeof d> => !!d && !kept.has(d.id)).map((d) => d.id);
    if (left.length) markDetached(left);
    if (r.groupId === undefined) return;
    modelStore.renameGroup(r.groupId, name);
    out = r.groupId;
  });
  return out === null ? { refused: 'layout' } : { id: out };
}

/** `editCirculationWhy`, the new group's id or null. */
export function editCirculation(id: number, c: CirculationEdit, fallbackMaterial: number): number | null {
  const r = editCirculationWhy(id, c, fallbackMaterial);
  return 'id' in r ? r.id : null;
}
