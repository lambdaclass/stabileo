import { modelStore } from './model.svelte';
import { physicalPlates } from './physical-plates';
import { plateLoops } from '../model/physical/plate';

const TOL = 1e-6;
export type P3 = { x: number; y: number; z: number };

export const at = (id: number): P3 | null => { const n = modelStore.nodes.get(id); return n ? { x: n.x, y: n.y, z: n.z ?? 0 } : null; };

function inside(pt: P3, poly: readonly P3[], rim = true): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / L2)) : 0;
    if (Math.hypot(a.x + t * dx - pt.x, a.y + t * dy - pt.y) < 1e-3) return rim;
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** The level slabs: each plate declared a slab and lying flat, its outline, openings and thickness. */
export function levelSlabs(): Array<{ id: number; z: number; outline: P3[]; holes: P3[][]; t: number; offset?: { x: number; y: number; z: number } }> {
  return physicalPlates().flatMap((pl) => {
    if (pl.physical.kind !== 'slab' || pl.physical.stair) return [];
    const loops = plateLoops(pl.group), outline = loops.outer.map(at);
    if (outline.length < 3 || outline.some((p) => !p) || outline.some((p) => Math.abs(p!.z - outline[0]!.z) > TOL)) return [];
    const holes = loops.holes.map((h) => h.map(at)).filter((h): h is P3[] => h.length >= 3 && h.every((p) => p));
    return [{ id: pl.id, z: outline[0]!.z, outline: outline as P3[], holes, t: pl.surface.thickness, ...(pl.surface.offset?.frame === 'global' ? { offset: pl.surface.offset } : {}) }];
  });
}

/** Whether a slab covers a point in plan: inside its outline or on it, and not inside an opening (its rim is still slab). */
export const covers = (s: ReturnType<typeof levelSlabs>[number], p: P3) => inside(p, s.outline) && !s.holes.some((h) => inside(p, h, false));

/** The slabs at a height containing a point in plan. */
export const slabAt = (slabs: ReturnType<typeof levelSlabs>, p: P3) => slabs.some((s) => Math.abs(s.z - p.z) < TOL && covers(s, p));

/** The thickest slab over the middle of a horizontal member, or none. */
export function slabOver(slabs: ReturnType<typeof levelSlabs>, a: P3, b: P3) {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: a.z };
  return slabs.filter((s) => Math.abs(s.z - a.z) < TOL && covers(s, mid)).sort((p, q) => q.t - p.t)[0];
}
