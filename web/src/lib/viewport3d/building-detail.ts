/**
 * The specs of the building's slabs and stairs drawn as built (`three/slab-detail.ts`), read from
 * the physical elements: each slab of a detailed type with its outline, top and ribs, and each
 * stair laid out again from its walking line, unless stairs are shown as ramps.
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
  if (buildingView.stairs === 'steps') for (const g of stairGroups()) {
    const c = g.circulation;
    const lay = layoutCirculation({ riserTarget: 0.175, maxSlope: 0.08, ...c, kinds: c.kinds ?? [] } as CirculationSpec);
    const q = g.quads[0] !== undefined ? modelStore.quads.get(g.quads[0]) : undefined;
    stairs.push({
      flights: lay.flights.map((f) => ({ a: f.a, b: f.b, zA: f.zA, zB: f.zB, kind: f.kind, ...(f.risers ? { risers: f.risers } : {}) })),
      landings: lay.landings.map((l) => ({ z: l.z, parts: l.parts })),
      width: c.width, waist: q?.thickness ?? c.asLoads?.waist ?? 0.15, ...(c.asLoads ? { asLoads: true } : {}),
    });
  }
  return { slabs, stairs };
}

type Circulation = Partial<CirculationSpec> & { path: P2[]; width: number; zFrom: number; zTo: number; asLoads?: { waist: number } };

/** The stairs (not the ramps, drawn as their plates) with the layout they were drawn with. */
function stairGroups(): Array<{ id: number; quads: number[]; circulation: Circulation }> {
  const out: Array<{ id: number; quads: number[]; circulation: Circulation }> = [];
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { kind?: string; circulation?: Circulation } | undefined;
    if (d?.kind === 'stair' && d.circulation) out.push({ id: g.id, quads: g.members.quads ?? [], circulation: d.circulation });
  }
  return out;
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
  if (buildingView.stairs === 'steps') for (const g of stairGroups()) add(g.id);
  return keys;
}
