/**
 * The specs of the building's slabs and stairs drawn as built (`three/slab-detail.ts`), read from
 * the physical elements: each slab of a detailed type with its outline, top and ribs, and each
 * stair laid out again from its walking line, unless stairs are shown as ramps.
 */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { slabOutlines } from '../model/building/slab-outlines';
import { spanAngleOf } from '../model/building/slab-span';
import { buildingView } from '../store/building-view.svelte';
import { storedCirculations } from '../model/building/circulation-on-plan';
import { DETAILED_SLABS, type SlabDetailSpec, type StairDetailSpec, type WallDetailSpec } from '../three/slab-detail';
import { byElement, modelColours, shellColourKey } from './model-colours.svelte';

/** Whether the building is drawn as built: in PRO's solid and sections views, but not in the plan view, which draws the plan of formwork. */
export function asBuiltShown(): boolean {
  return uiStore.analysisMode === 'pro' && (uiStore.renderMode3D === 'sections' || uiStore.renderMode3D === 'solid') && !uiStore.planView3D;
}

/** The slabs drawn as built, by group id. */
export function detailedSlabIds(): Set<number> {
  return new Set(slabOutlines().filter((o) => DETAILED_SLABS.has(o.typology ?? '')).map((o) => o.id));
}

export function buildingDetailSpecs(): { slabs: SlabDetailSpec[]; stairs: StairDetailSpec[]; walls: WallDetailSpec[] } {
  const slabs: SlabDetailSpec[] = [];
  for (const o of slabOutlines()) {
    const ty = o.typology ?? '';
    if (!DETAILED_SLABS.has(ty)) continue;
    const data = modelStore.model.groups.get(o.id)?.data, angle = spanAngleOf(data);
    const d = data as { ribs?: SlabDetailSpec['ribs']; hollowCore?: SlabDetailSpec['hollowCore']; deck?: SlabDetailSpec['deck']; spanDirection?: 'x' | 'y'; precast?: { depth: number }; surface?: { zones?: SlabDetailSpec['zones'] } } | undefined;
    slabs.push({
      outline: o.pts, holes: o.holes, top: o.z + o.rise, typology: ty, thickness: d?.precast?.depth ?? o.thickness,
      ...(d?.ribs ? { ribs: d.ribs } : {}), ...(d?.surface?.zones ? { zones: d.surface.zones } : {}), ...(d?.spanDirection ? { direction: d.spanDirection } : {}), ...(angle !== null ? { angle } : {}),
      ...(d?.hollowCore ? { hollowCore: d.hollowCore } : {}), ...(d?.deck ? { deck: d.deck } : {}),
      ...(byElement() ? { color: modelColours.hex(shellColourKey('slab', ty, true)) } : {}),
    });
  }
  const stairs: StairDetailSpec[] = [];
  if (buildingView.stairs === 'steps') for (const st of storedCirculations()) {
    if (st.kind !== 'stair') continue;
    const c = st.circulation, q = st.quads[0] !== undefined ? modelStore.quads.get(st.quads[0]) : undefined;
    stairs.push({
      flights: st.layout.flights.map((f) => ({ a: f.a, b: f.b, zA: f.zA, zB: f.zB, kind: f.kind, ...(f.risers ? { risers: f.risers } : {}) })),
      landings: st.layout.landings.map((l) => ({ z: l.z, parts: l.parts })),
      width: c.width, waist: q?.thickness ?? c.asLoads?.waist ?? 0.15, ...(c.asLoads ? { asLoads: true } : {}),
      ...(byElement() ? { color: modelColours.hex('stair') } : {}),
    });
  }
  const walls: WallDetailSpec[] = [];
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { kind?: string; typology?: string; carried?: { a: WallDetailSpec['a']; b: WallDetailSpec['b']; z0: number; z1: number; thickness: number } } | undefined;
    if (d?.kind !== 'wall' || !d.carried) continue;
    const c = d.carried;
    walls.push({ a: c.a, b: c.b, z0: c.z0, z1: c.z1, thickness: c.thickness, ...(byElement() ? { color: modelColours.hex(shellColourKey('wall', d.typology, false)) } : {}) });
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
  if (buildingView.stairs === 'steps') for (const st of storedCirculations()) if (st.kind === 'stair') add(st.id);
  return keys;
}
