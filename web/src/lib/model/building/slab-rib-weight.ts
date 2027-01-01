/**
 * The ribs or planks of a slab are placed at their spacing from its edge, so a panel that is not a
 * whole number of them wide holds more or fewer than its area says. Before each analysis the area
 * load that makes up the slab's weight (`slab-systems.ts`) takes the difference.
 */
import polygonClipping, { type Polygon } from 'polygon-clipping';
import { modelStore } from '../../store/model.svelte';
import { onBeforePlateAnalysis } from '../../store/physical-plates';
import { deadCaseId } from '../../store/use-zones';
import { patchGroupData } from './declare';
import { ribSystem, ribWeight } from './slab-ribs';
import { slabOutlines, type SlabOutline } from './slab-outlines';
import { CONCRETE_UNIT_WEIGHT } from './slab-catalogue';
import { addSlabLoad } from './slab-systems';
import type { P2 } from './draw-on-plan';

interface Balance { loadId: number; seat: number; q: number }
type Data = NonNullable<Parameters<typeof ribSystem>[0]> & {
  ribs?: { loadId?: number }; precast?: { loadId?: number }; dropLoads?: number[]; ribBalance?: Balance;
};

const closed = (loop: ReadonlyArray<P2 | readonly [number, number]>): Polygon => [loop.map((p) => ('x' in p ? [p.x, p.y] : [p[0], p[1]]) as [number, number])];

/** The slab's area less its holes and the zones that hold no ribs, m². */
function ribbedArea(o: SlabOutline, zones: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): number {
  const left = polygonClipping.difference(closed(o.pts), ...o.holes.map(closed), ...zones.map(closed));
  const ring = (r: ReadonlyArray<readonly [number, number]>) => Math.abs(r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  return left.reduce((s, poly) => s + ring(poly[0]!) - poly.slice(1).reduce((t, h) => t + ring(h), 0), 0);
}

/** Each slab's made-up weight for the ribs it has in the model; how many area loads it changed. */
export function balanceRibWeights(): number {
  const weighs = new Map<number, number>();
  for (const e of modelStore.elements.values()) {
    if (e.slabRib === undefined) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ), sec = modelStore.sections.get(e.sectionId), rho = modelStore.materials.get(e.materialId)?.rho;
    if (!a || !b || !sec || rho === undefined) continue;
    weighs.set(e.slabRib, (weighs.get(e.slabRib) ?? 0) + rho * sec.a * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)));
  }
  if (!weighs.size) return 0;
  let changed = 0;
  modelStore.batch(() => {
    for (const o of slabOutlines()) {
      const real = weighs.get(o.id), group = modelStore.model.groups.get(o.id), d = group?.data as Data | undefined, s = ribSystem(d, 0);
      if (real === undefined || !d || !s) continue;
      const area = ribbedArea(o, (d.surface?.zones ?? []).map((z) => z.outline));
      if (!(area > 1e-6)) continue;
      const rib = [...modelStore.elements.values()].find((e) => e.slabRib === o.id)!;
      const owed = ribWeight(s, modelStore.materials.get(rib.materialId)?.rho ?? CONCRETE_UNIT_WEIGHT) - real / area;
      changed += settle(o.id, d, owed);
    }
  });
  return changed;
}

function settle(slabId: number, d: Data, owed: number): number {
  const key = d.ribs ? 'ribs' : 'precast', own = d[key] as { loadId?: number } | undefined;
  let loadId = own?.loadId;
  if (loadId === undefined) {
    const dead = deadCaseId();
    if (!own || dead === null || Math.abs(owed) < 1e-6) return 0;
    loadId = addSlabLoad(slabId, dead, owed) ?? undefined;
    if (loadId === undefined) return 0;
    patchGroupData(slabId, { [key]: { ...own, loadId }, ribBalance: { loadId, seat: 0, q: owed } satisfies Balance });
    return 1;
  }
  const load = modelStore.model.groups.get(loadId)?.data as { q?: number } | undefined, was = d.ribBalance?.loadId === loadId ? d.ribBalance : undefined;
  // A load removed or given another value by hand is the engineer's.
  if (load?.q === undefined || (was && Math.abs(was.q - load.q) > 1e-9)) return 0;
  const seat = was?.seat ?? load.q, q = seat + owed;
  if (Math.abs(q - load.q) < 1e-9) return 0;
  patchGroupData(loadId, { q });
  for (const id of d.dropLoads ?? []) if (modelStore.model.groups.has(id)) patchGroupData(id, { q: -q });
  patchGroupData(slabId, { ribBalance: { loadId, seat, q } satisfies Balance });
  return 1;
}

onBeforePlateAnalysis(() => { balanceRibWeights(); });
