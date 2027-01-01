import type { CirculationLayout } from '../model/building/circulation';
import type { Solid, Vec3 } from './solids';

/**
 * A stair as it is poured: under each flight a slab whose top runs through the inner corners of the
 * steps, which is the line the calculation has, and the steps over it. The plates of the calculation
 * carry the steps as a load and have no shape of them.
 */
export function stairSolids(layout: CirculationLayout, width: number, waist: number): Solid[] {
  const out: Solid[] = [];
  for (const f of layout.flights) {
    const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y);
    if (L < 1e-6) continue;
    const up = f.zB >= f.zA, foot = up ? f.a : f.b, head = up ? f.b : f.a, z0 = Math.min(f.zA, f.zB), rise = Math.abs(f.zB - f.zA), u = { x: (head.x - foot.x) / L, y: (head.y - foot.y) / L }, h = width / 2;
    const at = (s: number, z: number): Vec3 => [foot.x + u.x * s + u.y * h, foot.y + u.y * s - u.x * h, z], across: Vec3 = [-u.y * width, u.x * width, 0], drop = (waist * Math.hypot(L, rise)) / L;
    out.push({ base: [at(0, z0 - drop), at(L, z0 + rise - drop), at(L, z0 + rise), at(0, z0)], holes: [], extrude: across });
    const n = f.kind === 'stairs' ? f.risers ?? 0 : 0, t = L / (n || 1), r = rise / (n || 1);
    for (let i = 0; i < n; i++) out.push({ base: [at(i * t, z0 + i * r), at((i + 1) * t, z0 + (i + 1) * r), at(i * t, z0 + (i + 1) * r)], holes: [], extrude: across });
  }
  for (const l of layout.landings) if (l.corners.length >= 3) out.push({ base: l.corners.map((c): Vec3 => [c.x, c.y, l.z - waist]), holes: [], extrude: [0, 0, waist] });
  return out;
}
