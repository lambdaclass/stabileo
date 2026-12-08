/**
 * A stair unrolled along its walking line, in section, to fit a box: run along, rise up, each
 * flight with its risers, each ramp straight, each landing level. For the panel's previews.
 */
import type { CirculationLayout } from './circulation';

export interface StairSection { paths: string[]; kinds: string[]; sz: (z: number) => number }

export function stairSection(lay: CirculationLayout, z0: number, z1: number, W = 300, H = 120, PAD = 14): StairSection {
  const runs: Array<{ x0: number; x1: number; z0: number; z1: number; kind: string; risers?: number }> = [];
  let x = 0;
  lay.flights.forEach((f, i) => {
    runs.push({ x0: x, x1: x + f.length, z0: f.zA, z1: f.zB, kind: f.kind, ...(f.risers ? { risers: f.risers } : {}) });
    x += f.length;
    const l = lay.landings[i];
    if (l) { const run = Math.min(l.run, 2); runs.push({ x0: x, x1: x + run, z0: l.z, z1: l.z, kind: 'landing' }); x += run; }
  });
  const span = Math.max(x, 0.5), rise = Math.max(Math.abs(z1 - z0), 0.5);
  const k = Math.min((W - 2 * PAD) / span, (H - 2 * PAD) / rise);
  const sx = (v: number) => PAD + v * k, sz = (v: number) => H - PAD - (v - Math.min(z0, z1)) * k;
  const paths = runs.map((r) => {
    if (r.kind !== 'stairs' || !r.risers) return `M${sx(r.x0)} ${sz(r.z0)} L${sx(r.x1)} ${sz(r.z1)}`;
    const n = r.risers, dz = (r.z1 - r.z0) / n, dx = n > 1 ? (r.x1 - r.x0) / (n - 1) : r.x1 - r.x0;
    let d = `M${sx(r.x0)} ${sz(r.z0)}`, cx = r.x0, cz = r.z0;
    for (let s = 0; s < n; s++) { cz += dz; d += ` L${sx(cx)} ${sz(cz)}`; if (s < n - 1) { cx += dx; d += ` L${sx(cx)} ${sz(cz)}`; } }
    return d;
  });
  return { paths, kinds: runs.map((r) => r.kind), sz };
}
