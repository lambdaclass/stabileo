/**
 * Which flight and which landing of a stair each of its plates is, read off where the plate stands:
 * its centroid on the flight's walking line, within its width, or level inside a landing. It holds
 * whatever ids the plates have now, after any mesh or cut, so what is linked to a flight follows it.
 */
import { layoutCirculation, type CirculationLayout } from './circulation';
import type { StoredCirculation } from './circulation-on-plan';

type P2 = { x: number; y: number };
type Nodes = ReadonlyMap<number, { x: number; y: number; z?: number }>;
type Quads = ReadonlyMap<number, { nodes: readonly number[] }>;

const TOL = 0.02;

function inside(p: P2, poly: readonly P2[]): boolean {
  let on = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) on = !on;
  }
  return on;
}

/** The layout a stored stair is laid out with. */
export function storedLayout(c: StoredCirculation): CirculationLayout {
  return layoutCirculation({ riserTarget: 0.175, maxSlope: 0.08, ...c, kinds: c.kinds ?? [] });
}

/** The plates of each flight and each landing (landing `i` joins flight `i` to `i + 1`). */
export function assignFlights(width: number, layout: Pick<CirculationLayout, 'flights' | 'landings'>, quads: readonly number[], m: { nodes: Nodes; quads: Quads }): { flights: number[][]; landings: number[][] } {
  const flights: number[][] = layout.flights.map(() => []), landings: number[][] = layout.landings.map(() => []);
  for (const id of quads) {
    const ps = m.quads.get(id)?.nodes.map((n) => m.nodes.get(n)).filter((p): p is NonNullable<typeof p> => !!p) ?? [];
    if (!ps.length) continue;
    const k = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length, z: ps.reduce((s, p) => s + (p.z ?? 0), 0) / ps.length };
    const level = Math.max(...ps.map((p) => p.z ?? 0)) - Math.min(...ps.map((p) => p.z ?? 0)) < TOL;
    const l = level ? layout.landings.findIndex((x) => Math.abs(x.z - k.z) < TOL && x.parts.some((part) => inside(k, part))) : -1;
    if (l >= 0) { landings[l]!.push(id); continue; }
    let best = -1, gap = Infinity;
    layout.flights.forEach((f, i) => {
      const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1, u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L };
      const t = (k.x - f.a.x) * u.x + (k.y - f.a.y) * u.y, w = Math.abs((k.x - f.a.x) * -u.y + (k.y - f.a.y) * u.x);
      // Between its ends in plan and in height: a flight right above another is not it.
      const zt = f.zA + (f.zB - f.zA) * Math.max(0, Math.min(1, t / L));
      const g = Math.max(0, -t, t - L) + Math.max(0, w - width / 2) + Math.abs(k.z - zt);
      if (g < gap) { gap = g; best = i; }
    });
    if (best >= 0 && gap < TOL + 0.5) flights[best]!.push(id);
  }
  return { flights, landings };
}
