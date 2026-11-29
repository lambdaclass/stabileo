/**
 * The specs of the building's slabs and stairs drawn as built (`three/slab-detail.ts`), read from
 * the physical elements: each slab of a detailed type with its outline, top and ribs, and each
 * flight of a stair laid out again from its walking line, unless stairs are shown as ramps.
 */
import { modelStore } from '../store/model.svelte';
import { slabOutlines } from '../model/building/slab-outlines';
import { buildingView } from '../store/building-view.svelte';
import { layoutCirculation, type CirculationSpec } from '../model/building/circulation';
import { DETAILED_SLABS, type SlabDetailSpec, type StairDetailSpec } from '../three/slab-detail';
import type { P2 } from '../model/building/draw-on-plan';

/** The slabs drawn as built, by group id. */
export function detailedSlabIds(): Set<number> {
  return new Set(slabOutlines().filter((o) => DETAILED_SLABS.has(o.typology ?? '')).map((o) => o.id));
}

export function buildingDetailSpecs(): { slabs: SlabDetailSpec[]; stairs: StairDetailSpec[] } {
  const slabs: SlabDetailSpec[] = [];
  for (const o of slabOutlines()) {
    const ty = o.typology ?? '';
    if (!DETAILED_SLABS.has(ty)) continue;
    const d = modelStore.model.groups.get(o.id)?.data as { ribs?: SlabDetailSpec['ribs']; hollowCore?: SlabDetailSpec['hollowCore']; deck?: SlabDetailSpec['deck']; spanDirection?: 'x' | 'y'; precast?: { depth: number }; surface?: { zones?: SlabDetailSpec['zones'] } } | undefined;
    slabs.push({
      outline: o.pts, top: o.z + o.rise, typology: ty, thickness: d?.precast?.depth ?? o.thickness,
      ...(d?.ribs ? { ribs: d.ribs } : {}), ...(d?.surface?.zones ? { zones: d.surface.zones } : {}), ...(d?.spanDirection ? { direction: d.spanDirection } : {}),
      ...(d?.hollowCore ? { hollowCore: d.hollowCore } : {}), ...(d?.deck ? { deck: d.deck } : {}),
    });
  }
  const stairs: StairDetailSpec[] = [];
  if (buildingView.stairs === 'steps') {
    for (const g of modelStore.model.groups.values()) {
      const d = g.data as { kind?: string; circulation?: Partial<CirculationSpec> & { path: P2[]; width: number; zFrom: number; zTo: number } } | undefined;
      if (d?.kind !== 'stair' || !d.circulation) continue;
      const lay = layoutCirculation({ riserTarget: 0.175, maxSlope: 0.08, ...d.circulation, kinds: d.circulation.kinds ?? [] } as CirculationSpec);
      for (const f of lay.flights) if (f.kind === 'stairs' && f.risers) stairs.push({ a: f.a, b: f.b, zA: f.zA, zB: f.zB, risers: f.risers, width: d.circulation.width });
    }
  }
  return { slabs, stairs };
}
