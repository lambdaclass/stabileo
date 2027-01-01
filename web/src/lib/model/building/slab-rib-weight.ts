/**
 * The ribs or planks of a slab are placed at their spacing from its edge, so a panel that is not a
 * whole number of them wide holds more or fewer than its area says. Before each analysis the area
 * load that makes up the slab's weight (`slab-systems.ts`) takes the difference.
 */
import { modelStore } from '../../store/model.svelte';
import { onBeforePlateAnalysis } from '../../store/physical-plates';
import { deadCaseId } from '../../store/use-zones';
import { patchGroupData } from './declare';
import { ribSystem, ribWeight } from './slab-ribs';
import { slabOutlines, type SlabOutline } from './slab-outlines';
import { addSlabLoad } from './slab-systems';
import { area, areaInBox } from '../../plan-reading/geometry';
import type { Pt } from '../../plan-reading/types';

interface Balance { loadId: number; seat: number; q: number }
type Data = NonNullable<Parameters<typeof ribSystem>[0]> & {
  ribs?: { loadId?: number }; precast?: { loadId?: number }; dropLoads?: number[]; ribBalance?: Balance;
};

/** The slab's area less its holes and its solid heads, rectangles along the axes that hold no ribs, m². */
function ribbedArea(o: SlabOutline, zones: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): number {
  const [outer, ...holes] = [o.pts, ...o.holes].map((loop) => loop.map((p): Pt => [p.x, p.y]));
  const less = (of: (loop: Pt[]) => number) => of(outer!) - holes.reduce((t, h) => t + of(h), 0);
  return less(area) - zones.reduce((t, z) => {
    const xs = z.map((p) => p[0]), ys = z.map((p) => p[1]), box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    return t + less((loop) => areaInBox(loop, box));
  }, 0);
}

/** Each slab's made-up weight for the ribs it has in the model; how many area loads it changed. */
export function balanceRibWeights(): number {
  const weighs = new Map<number, { kn: number; rho: number }>();
  for (const e of modelStore.elements.values()) {
    if (e.slabRib === undefined) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ), sec = modelStore.sections.get(e.sectionId), rho = modelStore.materials.get(e.materialId)?.rho;
    if (!a || !b || !sec || rho === undefined) continue;
    weighs.set(e.slabRib, { kn: (weighs.get(e.slabRib)?.kn ?? 0) + rho * sec.a * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)), rho });
  }
  if (!weighs.size) return 0;
  const due = slabOutlines().flatMap((o) => {
    const real = weighs.get(o.id), d = modelStore.model.groups.get(o.id)?.data as Data | undefined, s = ribSystem(d, 0);
    if (!real || !d || !s) return [];
    const m2 = ribbedArea(o, (d.surface?.zones ?? []).map((z) => z.outline));
    const put = m2 > 1e-6 ? settlement(o.id, d, ribWeight(s, real.rho) - real.kn / m2) : null;
    return put ? [put] : [];
  });
  if (due.length) modelStore.batch(() => { for (const put of due) put(); });
  return due.length;
}

/** How a slab's made-up weight takes what its ribs owe it, or null when it already does. */
function settlement(slabId: number, d: Data, owed: number): (() => void) | null {
  const key = d.ribs ? 'ribs' : 'precast', own = d[key] as { loadId?: number } | undefined;
  const loadId = own?.loadId;
  if (loadId === undefined) {
    const dead = deadCaseId();
    if (!own || dead === null || Math.abs(owed) < 1e-6) return null;
    return () => {
      const made = addSlabLoad(slabId, dead, owed);
      if (made !== null) patchGroupData(slabId, { [key]: { ...own, loadId: made }, ribBalance: { loadId: made, seat: 0, q: owed } satisfies Balance });
    };
  }
  const load = modelStore.model.groups.get(loadId)?.data as { q?: number } | undefined, was = d.ribBalance?.loadId === loadId ? d.ribBalance : undefined;
  // A load removed or given another value by hand is the engineer's.
  if (load?.q === undefined || (was && Math.abs(was.q - load.q) > 1e-9)) return null;
  const seat = was?.seat ?? load.q, q = seat + owed;
  if (Math.abs(q - load.q) < 1e-9) return null;
  return () => {
    patchGroupData(loadId, { q });
    for (const id of d.dropLoads ?? []) if (modelStore.model.groups.has(id)) patchGroupData(id, { q: -q });
    patchGroupData(slabId, { ribBalance: { loadId, seat, q } satisfies Balance });
  };
}

onBeforePlateAnalysis(() => { balanceRibWeights(); });
