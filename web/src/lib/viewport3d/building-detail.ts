/**
 * The specs of the building's slabs and stairs drawn as built (`three/slab-detail.ts`), read from
 * the physical elements: each slab of a detailed type with its outline, top and ribs, and each
 * stair laid out again from its walking line, unless stairs are shown as ramps.
 */
import * as THREE from 'three';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { slabOutlines } from '../model/building/slab-outlines';
import { spanAngleOf } from '../model/building/slab-span';
import { buildingView } from '../store/building-view.svelte';
import { buildTimelapse } from '../store/build-timelapse.svelte';
import { storedCirculations } from '../model/building/circulation-on-plan';
import { DETAILED_SLABS, type SlabDetailSpec, type StairDetailSpec, type WallDetailSpec } from '../three/slab-detail';
import { byElement, modelColours, shellColourKey } from './model-colours.svelte';
import { COLORS } from '../three/selection-helpers';
import { flightCorners3 } from '../model/building/circulation';
import { RIB_GROUP_KIND } from '../model/building/slab-ribs';

/** Whether the building is drawn as built: in PRO's solid and sections views, but not in the plan view, which draws the plan of formwork, nor while the build timelapse puts it up piece by piece. */
export function asBuiltShown(): boolean {
  return uiStore.analysisMode === 'pro' && (uiStore.renderMode3D === 'sections' || uiStore.renderMode3D === 'solid') && !uiStore.planView3D && !buildTimelapse.active;
}

/** The slabs drawn as built, by group id. */
export function detailedSlabIds(): Set<number> {
  return new Set(slabOutlines().filter((o) => DETAILED_SLABS.has(o.typology ?? '')).map((o) => o.id));
}

/** The colour of the slab, stair or wall these groups are: the selection's when one is picked, its kind's when elements are coloured by it, else none. */
export function detailColour(groups: readonly number[]): number | undefined {
  const picked = (id: number) => uiStore.selectedPlates.has(id)
    || (modelStore.model.groups.get(id)?.members.quads ?? []).some((q) => uiStore.selectedShells.has(`q${q}`));
  if (groups.some(picked)) return COLORS.elementSelected;
  const d = modelStore.model.groups.get(groups[0]!)?.data as { kind?: string; typology?: string } | undefined;
  if (!d || !byElement()) return undefined;
  return modelColours.hex(d.kind === 'slab' || d.kind === 'wall' ? shellColourKey(d.kind, d.typology, d.kind === 'slab') : 'stair');
}
const tinted = (groups: readonly number[]) => { const color = detailColour(groups); return color === undefined ? {} : { color }; };

/**
 * What the building draws beside its analysis model: with `asBuilt`, its detailed slabs and its
 * stairs as built; always, what carries nothing in the model and is a load instead (a stair put on
 * its supports as loads, an infill or a partition), drawn see-through, lit when picked.
 */
export function buildingDetailSpecs(asBuilt = true): { slabs: SlabDetailSpec[]; stairs: StairDetailSpec[]; walls: WallDetailSpec[] } {
  const slabs: SlabDetailSpec[] = [];
  if (asBuilt) for (const o of slabOutlines()) {
    const ty = o.typology ?? '';
    if (!DETAILED_SLABS.has(ty)) continue;
    const data = modelStore.model.groups.get(o.id)?.data, angle = spanAngleOf(data);
    const d = data as { ribs?: SlabDetailSpec['ribs']; hollowCore?: SlabDetailSpec['hollowCore']; deck?: SlabDetailSpec['deck']; spanDirection?: 'x' | 'y'; precast?: { depth: number }; surface?: { zones?: SlabDetailSpec['zones'] } } | undefined;
    slabs.push({
      id: o.id, outline: o.pts, holes: o.holes, top: o.z + o.rise, typology: ty, thickness: d?.precast?.depth ?? o.thickness,
      ...(d?.ribs ? { ribs: d.ribs } : {}), ...(d?.surface?.zones ? { zones: d.surface.zones } : {}), ...(d?.spanDirection ? { direction: d.spanDirection } : {}), ...(angle !== null ? { angle } : {}),
      ...(d?.hollowCore ? { hollowCore: d.hollowCore } : {}), ...(d?.deck ? { deck: d.deck } : {}),
      ...tinted([o.id]),
    });
  }
  const stairs: StairDetailSpec[] = [];
  for (const st of storedCirculations()) {
    const c = st.circulation, q = st.quads[0] !== undefined ? modelStore.quads.get(st.quads[0]) : undefined;
    // A stair of plates is drawn as built only with its steps; one put as loads has no plates to show it.
    if (!c.asLoads && (!asBuilt || buildingView.stairs !== 'steps' || st.kind !== 'stair')) continue;
    const steps = buildingView.stairs === 'steps';
    stairs.push({
      id: st.id, parts: st.groups, flights: st.layout.flights.map((f) => ({ a: f.a, b: f.b, zA: f.zA, zB: f.zB, kind: steps ? f.kind : 'ramp', ...(f.risers && steps ? { risers: f.risers } : {}) })),
      landings: st.layout.landings.map((l) => ({ z: l.z, parts: l.parts })),
      width: c.width, waist: q?.thickness ?? c.asLoads?.waist ?? 0.15, ...(c.asLoads ? { asLoads: true } : {}),
      ...tinted(st.groups),
    });
  }
  const walls: WallDetailSpec[] = [];
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { kind?: string; typology?: string; carried?: { a: WallDetailSpec['a']; b: WallDetailSpec['b']; z0: number; z1: number; thickness: number } } | undefined;
    if (d?.kind !== 'wall' || !d.carried) continue;
    const c = d.carried;
    walls.push({ id: g.id, a: c.a, b: c.b, z0: c.z0, z1: c.z1, thickness: c.thickness, ...tinted([g.id]) });
  }
  return { slabs, stairs, walls };
}

/** The shells drawn as built instead (`P`/`q`/`p` keys of the scene), to be shown only as ghosts. */
export function asBuiltShellKeys(): Set<string> {
  const keys = new Set<string>();
  const add = (id: number) => {
    const g = modelStore.model.groups.get(id);
    keys.add(`P${id}`);
    for (const q of g?.members.quads ?? []) keys.add(`q${q}`);
    for (const q of g?.members.plates ?? []) keys.add(`p${q}`);
  };
  for (const id of detailedSlabIds()) add(id);
  if (buildingView.stairs === 'steps') for (const st of storedCirculations()) if (st.kind === 'stair') st.groups.forEach(add);
  return keys;
}

/** The members standing for the ribs or planks of the slabs drawn as built, to be shown only as ghosts too. */
export function asBuiltRibElements(): Set<number> {
  const out = new Set<number>();
  const slabs = detailedSlabIds();
  for (const g of modelStore.model.groups.values()) {
    if (g.kind !== RIB_GROUP_KIND || !slabs.has((g.data as { slab?: number } | undefined)?.slab ?? -1)) continue;
    for (const e of g.members.elements ?? []) out.add(e);
  }
  return out;
}

/**
 * The stair put as loads or the wall carried as a load whose drawing a ray meets first, and how far
 * along the ray: they have no shells for a pick to land on.
 */
export function carriedUnderRay(ray: THREE.Ray): { id: number; d: number } | null {
  let best: { id: number; d: number } | null = null;
  const v = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.y, p.z);
  const hit = new THREE.Vector3();
  const tryQuad = (id: number, q: Array<{ x: number; y: number; z: number }>) => {
    for (let k = 1; k + 1 < q.length; k++) {
      if (!ray.intersectTriangle(v(q[0]!), v(q[k]!), v(q[k + 1]!), false, hit)) continue;
      const d = hit.distanceTo(ray.origin);
      if (!best || d < best.d) best = { id, d };
    }
  };
  for (const st of storedCirculations()) {
    if (!st.circulation.asLoads) continue;
    for (const f of st.layout.flights) tryQuad(st.id, flightCorners3(f, st.circulation.width));
    for (const l of st.layout.landings) for (const part of l.parts) tryQuad(st.id, part.map((p) => ({ x: p.x, y: p.y, z: l.z })));
  }
  for (const g of modelStore.model.groups.values()) {
    const c = (g.data as { kind?: string; carried?: { a: { x: number; y: number }; b: { x: number; y: number }; z0: number; z1: number } } | undefined);
    if (c?.kind !== 'wall' || !c.carried) continue;
    const w = c.carried;
    tryQuad(g.id, [{ ...w.a, z: w.z0 }, { ...w.b, z: w.z0 }, { ...w.b, z: w.z1 }, { ...w.a, z: w.z1 }]);
  }
  return best;
}
