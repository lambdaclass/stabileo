/**
 * What a slab's typology does to the model, not only to its name: a ribbed slab (joists one way,
 * a waffle two ways) keeps its topping as the plate and its ribs become members under it
 * (`slab-ribs.ts`), so the load goes along the ribs and the stiffness is theirs; an area load on the
 * dead case makes the whole weigh what the slab does. The rib geometry is kept as the slab's
 * system, which the ribbed design reads.
 */
import { modelStore } from '../../store/model.svelte';
import { setSlabSystem } from '../../store/special-floors';
import { addFloorLoadDef, removeFloorLoadDef, removeLoadZone } from '../../store/defined-loads';
import { addPlateLoad, onBeforePlateAnalysis, plateEntry, setPlateProperties, setPlateZones } from '../../store/physical-plates';
import { slabOutlines, type SlabOutline } from './slab-outlines';
import { createUseZone, deadCaseId } from '../../store/use-zones';
import { patchGroupData } from './declare';
import { beamsAtLevel, columnsAtLevel, distToSegment, type P2 } from './draw-on-plan';
import { wallsAtLevel } from './plan-supports';
import { solidStrips, wholeBands, type Band, type Outline } from './solid-strips';
import { insidePolygon } from './slab-panels';
import { compositeConcrete, deckOf, hollowCore, CONCRETE_UNIT_WEIGHT } from './slab-catalogue';
import { angleAxis, spanDegrees, type SpanDir } from './slab-span';
import { ribbedProperties, CONCRETE_WEIGHT, type RibbedGeometry } from '../../engine/design/slabs/ribbed';
import { outdateMeshesRibsMiss, ribSystem, ribWeight, syncSlabRibs } from './slab-ribs';
import { ribbedGeometry, type Ribs } from './slab-weight';

export { DEFAULT_RIBS, ribbedGeometry, type Ribs } from './slab-weight';

/** A slab's thickness: on its plate when it is one, else on the shells it was placed as. */
function setSlabThickness(groupId: number, thickness: number): void {
  if (plateEntry(groupId)) { setPlateProperties(groupId, { thickness }); return; }
  for (const q of modelStore.model.groups.get(groupId)?.members.quads ?? []) modelStore.updateQuad(q, { thickness });
}

/** An area load over the whole slab for a case, as a definition that follows its mesh; its id. */
export function addSlabLoad(groupId: number, caseId: number, q: number): number | null {
  if (plateEntry(groupId)) return addPlateLoad(groupId, caseId, q);
  const g = modelStore.model.groups.get(groupId);
  return g ? addFloorLoadDef(`${g.name} · q`, { caseId, q, target: { by: 'group', groupId }, distribution: 'slab' }) : null;
}

/**
 * The plate a ribbed slab keeps, its topping, and the area load that makes the topping and its rib
 * members (`slab-ribs.ts`) weigh what the slab does (kN/m², may be negative).
 */
export function ribbedModel(g: RibbedGeometry): { thickness: number; extraWeight: number } {
  const p = ribbedProperties(g);
  const s = ribSystem({ typology: g.spacingY ? 'waffle' : 'joist', ribs: { h: g.h, c: g.c, spacing: g.spacingX, rib: g.ribBottom } }, 0)!;
  return { thickness: s.topping, extraWeight: p.selfWeight - CONCRETE_WEIGHT * s.topping - ribWeight(s, CONCRETE_WEIGHT) };
}

/** A hollow-core or composite slab's topping and the area load that makes it and its members weigh what its sheet says, kN/m², at the shells' unit weight. */
export function precastModel(kind: 'hollowCore' | 'composite', p: { depth: number; deck?: string; width?: number }, rho: number): { thickness: number; extraWeight: number } {
  const s = ribSystem({ typology: kind, precast: p }, 0)!;
  const deck = deckOf(p.deck);
  const weight = kind === 'hollowCore' ? hollowCore(p.depth, undefined, p.width).weight : compositeConcrete(deck, p.depth).area * rho + deck.sheetWeight;
  return { thickness: s.topping, extraWeight: weight - rho * s.topping - ribWeight(s, rho) };
}

/** Whether an area load is over this slab: a copied slab can name the loads of the one it was copied from. */
export function weighsSlab(groupId: number, loadId: number): boolean {
  const t = (modelStore.model.groups.get(loadId)?.data as { target?: { by?: string; groupId?: number } } | undefined)?.target;
  return t?.by === 'group' && t.groupId === groupId;
}

function dropWeightLoad(groupId: number, loadId: number | undefined): void {
  if (loadId !== undefined && weighsSlab(groupId, loadId)) removeFloorLoadDef(loadId);
}

/**
 * Seats a slab as its typology: for a ribbed one, the equivalent thickness, the ribs' weight on
 * the dead case and the system; for a solid one, none of them. A slab seated before loses the
 * weight load it was given then, so a change of type leaves no stale load. Returns what it did.
 */
export function seatSlabSystem(groupId: number, typology: string | undefined, ribs: Ribs, direction: SpanDir): { thickness: number; extraWeight: number } | null {
  const before = (modelStore.model.groups.get(groupId)?.data as { ribs?: { loadId?: number } } | undefined)?.ribs;
  if (before && (typology === 'hollowCore' || typology === 'composite')) {
    modelStore.batch(() => {
      dropWeightLoad(groupId, before.loadId);
      setSlabSystem(`S${groupId}`, null);
      patchGroupData(groupId, { ribs: undefined });
      seatDropPanels(groupId);
    });
  }
  const precast = seatPrecastSystem(groupId, typology, direction);
  if (precast) return precast;
  const g = ribbedGeometry(typology, ribs);
  if (!g && !before) return null;
  const m = g ? ribbedModel(g) : null;
  modelStore.batch(() => {
    dropWeightLoad(groupId, before?.loadId);
    if (!g || !m) {
      setSlabSystem(`S${groupId}`, null);
      patchGroupData(groupId, { ribs: undefined, ...(typology === 'hollowCore' || typology === 'composite' ? {} : { spanAngle: undefined }) });
      seatDropPanels(groupId);
      return;
    }
    setSlabThickness(groupId, m.thickness);
    const dead = deadCaseId();
    const loadId = dead !== null && Math.abs(m.extraWeight) > 1e-6 ? addSlabLoad(groupId, dead, m.extraWeight) : null;
    const axis = angleAxis(direction), angle = spanDegrees(direction);
    setSlabSystem(`S${groupId}`, { ribbed: g, direction: axis, angle });
    patchGroupData(groupId, { ribs: { ...ribs, direction: axis, ...(loadId !== null ? { loadId } : {}) }, spanAngle: angle });
    seatDropPanels(groupId);
  });
  return m;
}

type SolidZone = { outline: Outline; thickness: number; kind: 'drop' | 'strip' };

/** A waffle slab's solid heads over the columns it rests on: L/6 from each one's axis towards each neighbour, within the slab. */
function dropPanels(poly: readonly P2[], z: number, h: number): SolidZone[] {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const cols = columnsAtLevel(z).map((c) => c.footprint.center).filter((c) => insidePolygon(c, poly) || poly.some((p, k) => distToSegment(c, p, poly[(k + 1) % poly.length]!) < 0.3));
  const span = (c: P2, dir: [number, number]) => {
    let best = Infinity;
    for (const o of cols) {
      const dx = o.x - c.x, dy = o.y - c.y, along = dx * dir[0] + dy * dir[1], across = Math.abs(dx * -dir[1] + dy * dir[0]);
      if (along > 0.3 && across < 0.5) best = Math.min(best, along);
    }
    return best;
  };
  return cols.flatMap((c): SolidZone[] => {
    const reach = ([+1, -1] as const).map((s) => [span(c, [s, 0]), span(c, [0, s])]);
    const ext = (l: number, other: number) => (Number.isFinite(l) ? l / 6 : Number.isFinite(other) ? other / 6 : 0);
    const xp = ext(reach[0]![0]!, reach[1]![0]!), xm = ext(reach[1]![0]!, reach[0]![0]!), yp = ext(reach[0]![1]!, reach[1]![1]!), ym = ext(reach[1]![1]!, reach[0]![1]!);
    const x0 = Math.max(box.x0, c.x - xm), x1 = Math.min(box.x1, c.x + xp), y0 = Math.max(box.y0, c.y - ym), y1 = Math.min(box.y1, c.y + yp);
    return x1 - x0 < 0.1 || y1 - y0 < 0.1 ? [] : [{ outline: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], thickness: h, kind: 'drop' }];
  });
}

const supportsAt = (z: number): Band[] => wholeBands([...beamsAtLevel(z), ...wallsAtLevel(z)]);

/** Where a ribbed slab is solid as the model stands: a waffle's heads, and its strips over the beams and walls of its level. */
function solidZones(o: SlabOutline, typology: string, ribs: Ribs, supports: (z: number) => Band[] = supportsAt): SolidZone[] {
  const heads = typology === 'waffle' ? dropPanels(o.pts, o.z, ribs.h) : [];
  if (!((ribs.solid ?? 0) > 0)) return heads;
  const strips = solidStrips(o, ribs.solid!, supports(o.z), heads.map((h) => h.outline));
  return [...heads, ...strips.map((outline): SolidZone => ({ outline, thickness: ribs.h, kind: 'strip' }))];
}

/**
 * A ribbed slab's solid zones: a waffle's drop panels, its full depth about each column it rests on,
 * reaching L/6 from the column's axis towards each neighbouring column (CIRSOC 201-2025 8.2.4, as
 * ACI 318-19 8.2.4), or as far towards a side with none as towards the other, within the slab; and
 * its strips over the beams and walls that carry it (`solid-strips.ts`). They are zones of the plate
 * of that thickness (`setPlateZones`); the ribs' weight made up over the whole slab is taken off them
 * by an area load, since there the shells already weigh the solid depth. Placed again from scratch
 * each time; none for a slab without ribs.
 */
export function seatDropPanels(groupId: number): number {
  const e = plateEntry(groupId), o = e && slabOutlines().find((x) => x.id === groupId);
  if (!e) return 0;
  const d = e.group.data as { typology?: string; ribs?: Ribs; dropLoads?: number[] } | undefined;
  let n = 0;
  modelStore.batch(() => {
    for (const id of d?.dropLoads ?? []) if (modelStore.model.groups.has(id)) { const def = modelStore.model.groups.get(id)!; const zoneId = (def.data as { target?: { zoneId?: number } } | undefined)?.target?.zoneId; removeFloorLoadDef(id); if (zoneId !== undefined && modelStore.model.groups.has(zoneId)) removeLoadZone(zoneId); }
    const geom = d?.ribs ? ribbedGeometry(d.typology, d.ribs) : null, holds = geom && (d?.typology === 'waffle' || (d?.ribs?.solid ?? 0) > 0);
    if (!geom || !holds || !o) {
      setPlateZones(groupId, undefined);
      if (d?.dropLoads) patchGroupData(groupId, { dropLoads: undefined });
      return;
    }
    const zones = solidZones(o, d!.typology!, d!.ribs!);
    setPlateZones(groupId, zones);
    const dead = deadCaseId(), extra = ribbedModel(geom).extraWeight;
    patchGroupData(groupId, { dropLoads: dead !== null && Math.abs(extra) > 1e-6 ? addDropLoads(e.name, o.z, zones, dead, -extra) : [] });
    n = zones.length;
  });
  return n;
}

const placed = (zones: ReadonlyArray<{ outline: ReadonlyArray<readonly [number, number]>; thickness: number }>) =>
  JSON.stringify(zones.map((z) => [Math.round(z.thickness * 1e6), z.outline.map(([x, y]) => [Math.round(x * 1e5), Math.round(y * 1e5)])]));

/** The slabs whose solid strips do not lie where their beams and walls are now, seated again; how many. */
export function syncSolidStrips(): number {
  const known = new Map<number, Band[]>(), supports = (z: number) => { const at = known.get(z) ?? supportsAt(z); known.set(z, at); return at; };
  const moved = slabOutlines().filter((o) => {
    const d = modelStore.model.groups.get(o.id)?.data as { typology?: string; ribs?: Ribs; surface?: { zones?: SolidZone[] } } | undefined;
    if (!((d?.ribs?.solid ?? 0) > 0) || !ribbedGeometry(d!.typology, d!.ribs!) || !plateEntry(o.id)) return false;
    return placed(solidZones(o, d!.typology!, d!.ribs!, supports)) !== placed(d!.surface?.zones ?? []);
  });
  if (moved.length) modelStore.batch(() => { for (const o of moved) seatDropPanels(o.id); });
  return moved.length;
}

onBeforePlateAnalysis(() => { if (syncSolidStrips()) { syncSlabRibs(); outdateMeshesRibsMiss(); } });

/** An area load on each of a slab's drop panels; their ids. */
export function addDropLoads(name: string, z: number, zones: ReadonlyArray<{ outline: ReadonlyArray<readonly [number, number]> }>, caseId: number, q: number): number[] {
  return zones.flatMap((zn, k) => {
    const zoneId = createUseZone(zn.outline.map(([x, y]) => ({ x, y })), z, `${name} · A${k + 1}`);
    if (zoneId < 0) return [];
    patchGroupData(zoneId, { internal: true });
    return [addFloorLoadDef(`${name} · A${k + 1}`, { caseId, q, target: { by: 'zone', zoneId }, distribution: 'slab' })];
  });
}

/**
 * A hollow-core or composite slab seated from the catalogue (`slab-catalogue.ts`): the plate is its
 * topping, the planks or the deck's ribs are members under it (`slab-ribs.ts`), and the rest of its
 * real weight, more or less than theirs, is an area load on the dead case. Its depth is the one it was drawn with, kept so seating it again does not
 * compound. A slab of another type loses what an earlier seat gave it. Null when it is neither.
 */
export function seatPrecastSystem(groupId: number, typology: string | undefined, direction: SpanDir): { thickness: number; extraWeight: number } | null {
  const o = slabOutlines().find((x) => x.id === groupId);
  const grp = modelStore.model.groups.get(groupId);
  if (!o || !grp) return null;
  const plate = plateEntry(groupId);
  const firstShell = (grp.members.quads ?? [])[0];
  const materialId = plate?.surface.materialId ?? (firstShell !== undefined ? modelStore.quads.get(firstShell)?.materialId : undefined) ?? 1;
  const data = (grp.data ?? {}) as Record<string, unknown> & { precast?: { depth: number; deck?: string; width?: number; loadId?: number } };
  const before = data.precast;
  const kind = typology === 'hollowCore' || typology === 'composite' ? typology : null;
  if (!kind && !before) return null;
  let out: { thickness: number; extraWeight: number } | null = null;
  modelStore.batch(() => {
    dropWeightLoad(groupId, before?.loadId);
    if (!kind) {
      patchGroupData(groupId, { precast: undefined, hollowCore: undefined, deck: undefined, spanDirection: undefined, ...(typology === 'joist' || typology === 'waffle' ? {} : { spanAngle: undefined }) });
      return;
    }
    const depth = before?.depth ?? o.thickness;
    const rho = modelStore.materials.get(materialId)?.rho ?? CONCRETE_UNIT_WEIGHT;
    const extra: Record<string, unknown> = {};
    if (kind === 'hollowCore') {
      const hc = hollowCore(depth, undefined, before?.width);
      extra.hollowCore = { width: hc.width, cores: hc.cores, diameter: hc.diameter };
      extra.deck = undefined;
    } else {
      const deck = deckOf(before?.deck);
      extra.deck = { height: deck.height, pitch: deck.pitch, bottom: deck.bottom, top: deck.top };
      extra.hollowCore = undefined;
    }
    // The plate keeps the topping; the planks or deck ribs are members under it (`slab-ribs.ts`).
    const { thickness, extraWeight } = precastModel(kind, { depth, ...(before?.deck ? { deck: before.deck } : {}), ...(before?.width ? { width: before.width } : {}) }, rho);
    setSlabThickness(groupId, thickness);
    const dead = deadCaseId();
    const loadId = dead !== null && Math.abs(extraWeight) > 1e-6 ? addSlabLoad(groupId, dead, extraWeight) : null;
    patchGroupData(groupId, { ...extra, spanDirection: angleAxis(direction), spanAngle: spanDegrees(direction), precast: { depth, ...(before?.deck ? { deck: before.deck } : {}), ...(kind === 'hollowCore' && before?.width ? { width: before.width } : {}), ...(loadId !== null ? { loadId } : {}) } });
    out = { thickness, extraWeight };
  });
  return out;
}
