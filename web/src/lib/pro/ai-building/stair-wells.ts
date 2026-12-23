import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import { flightCorners3, type CirculationLayout } from '../../model/building/circulation';

/** Shared area under which a slab and a well only meet along an edge: drawing noise, m². */
export const NOISE_AREA = 1e-3;
/** A piece of slab left beside a well narrower than this is a sliver, left out with the well, m. */
export const NARROWEST = 0.4;
/** Below this, metres and square metres are the same number: rounding, not a decision. */
const EPS = 1e-9;

export function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}

function ringLength(r: Ring): number {
  let n = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; n += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  return n;
}

export const polygonArea = (p: Polygon) => ringArea(p[0]!) - p.slice(1).reduce((s, h) => s + ringArea(h), 0);
export const area = (m: MultiPolygon) => m.reduce((s, p) => s + polygonArea(p), 0);
const open = (r: Ring): Ring => (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r.slice(0, -1) : r);
export const openPolygon = (p: Polygon): Polygon => p.map(open);

export function union(parts: readonly MultiPolygon[]): MultiPolygon {
  const some = parts.filter((p) => p.length);
  if (!some.length) return [];
  return polygonClipping.union(some[0]!, ...some.slice(1));
}

export function intersection(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  return a.length && b.length ? polygonClipping.intersection(a, b) : [];
}

export function difference(a: MultiPolygon, b: MultiPolygon): MultiPolygon {
  if (!a.length) return [];
  return b.length ? polygonClipping.difference(a, b) : a;
}

/** The plan a stair climbs through, its flights and landings, as laid out. */
export function wellOfLayout(layout: CirculationLayout, width: number): MultiPolygon {
  return union([
    ...layout.flights.map((f): MultiPolygon => [[flightCorners3(f, width).map((c) => [c.x, c.y] as [number, number])]]),
    ...layout.landings.flatMap((l) => l.parts.map((p): MultiPolygon => [[p.map((c) => [c.x, c.y] as [number, number])]])),
  ]);
}

export function wellOfRings(rings: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): MultiPolygon {
  return union(rings.map((r): MultiPolygon => [[r.map((p) => [p[0], p[1]] as [number, number])]]));
}

/** The well grown by `r` all round: its sides moved out as bands and its corners as squares. */
export function grown(well: MultiPolygon, r: number): MultiPolygon {
  const parts: MultiPolygon[] = [well];
  for (const poly of well) for (const loop of poly) {
    const pts = open(loop);
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-9) return;
      const n = [(-(b[1] - a[1]) / L) * r, ((b[0] - a[0]) / L) * r] as const;
      parts.push([[[[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]]]);
      parts.push([[[[a[0] - r, a[1] - r], [a[0] + r, a[1] - r], [a[0] + r, a[1] + r], [a[0] - r, a[1] + r]]]]);
    });
  }
  return union(parts);
}

function insidePolygon(p: readonly [number, number], poly: Polygon): boolean {
  let inside = false;
  for (const loop of poly) {
    const r = open(loop);
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[i]!, b = r[j]!;
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
  }
  return inside;
}

/** How much of a walking line lies inside a region, m: the same for the same line however many points it is drawn with. */
export function lengthInside(path: ReadonlyArray<readonly [number, number]>, region: MultiPolygon): number {
  let total = 0;
  for (let k = 0; k + 1 < path.length; k++) {
    const a = path[k]!, b = path[k + 1]!, d = [b[0] - a[0], b[1] - a[1]] as const, L = Math.hypot(d[0], d[1]);
    if (L < 1e-12) continue;
    const ts = [0, 1];
    for (const poly of region) for (const loop of poly) {
      const r = open(loop);
      r.forEach((p, i) => {
        const q = r[(i + 1) % r.length]!, e = [q[0] - p[0], q[1] - p[1]] as const, den = d[0] * e[1] - d[1] * e[0];
        if (Math.abs(den) < 1e-12) return;
        const w = [p[0] - a[0], p[1] - a[1]] as const;
        const t = (w[0] * e[1] - w[1] * e[0]) / den, u = (w[0] * d[1] - w[1] * d[0]) / den;
        if (t > 0 && t < 1 && u >= -1e-12 && u <= 1 + 1e-12) ts.push(t);
      });
    }
    ts.sort((x, y) => x - y);
    for (let i = 0; i + 1 < ts.length; i++) {
      const t0 = ts[i]!, t1 = ts[i + 1]!;
      if (t1 - t0 < 1e-12) continue;
      const m: [number, number] = [a[0] + d[0] * (t0 + t1) / 2, a[1] + d[1] * (t0 + t1) / 2];
      if (region.some((poly) => insidePolygon(m, poly))) total += (t1 - t0) * L;
    }
  }
  return total;
}

export function pathLength(path: ReadonlyArray<readonly [number, number]>): number {
  let n = 0;
  for (let k = 0; k + 1 < path.length; k++) n += Math.hypot(path[k + 1]![0] - path[k]![0], path[k + 1]![1] - path[k]![1]);
  return n;
}

/**
 * A slab outline with the stair wells it covers taken out, so nobody climbing meets it overhead.
 * `whole` when it only meets them along an edge; else what is left, each piece with its holes,
 * how much the wells took (`cut`) and how much went with them as slivers (`slivers`), m²: the
 * slab's area is the pieces', the cut's and the slivers', each counted once.
 */
export type WellCut = { kind: 'whole' } | { kind: 'cut'; pieces: Polygon[]; cut: number; slivers: number };

/**
 * A rectangular well grown to the slab's edge on each side where less than `NARROWEST` of slab
 * would stay: the strip a wall's thickness wide between a stairwell and its beams goes with it.
 */
function toEdges(poly: Polygon, slab: Ring): Polygon {
  const xs = slab.map((p) => p[0]), ys = slab.map((p) => p[1]);
  const [sx0, sx1, sy0, sy1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const r = poly[0]!, px = r.map((p) => p[0]), py = r.map((p) => p[1]);
  let [x0, x1, y0, y1] = [Math.min(...px), Math.max(...px), Math.min(...py), Math.max(...py)];
  const box = (x1 - x0) * (y1 - y0);
  if (poly.length > 1 || Math.abs(polygonArea(poly) - box) > 1e-6 * Math.max(1, box)) return poly;
  if (x0 - sx0 < NARROWEST - EPS) x0 = Math.min(x0, sx0) - 1e-6;
  if (sx1 - x1 < NARROWEST - EPS) x1 = Math.max(x1, sx1) + 1e-6;
  if (y0 - sy0 < NARROWEST - EPS) y0 = Math.min(y0, sy0) - 1e-6;
  if (sy1 - y1 < NARROWEST - EPS) y1 = Math.max(y1, sy1) + 1e-6;
  return [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
}

export function cutWells(slab: Ring, wells: readonly MultiPolygon[]): WellCut {
  const all = union(wells.filter((w) => w.length));
  const own: MultiPolygon = [[open(slab)]];
  const met = area(intersection(own, all));
  if (met <= NOISE_AREA + EPS) return { kind: 'whole' };
  const taken = union([all, all.map((p) => toEdges(p, open(slab)))]);
  const left = difference(own, taken);
  const pieces = left.filter((p) => { const a = polygonArea(p); return a > NOISE_AREA && (2 * a) / ringLength(p[0]!) >= NARROWEST - EPS; }).map(openPolygon);
  const kept = pieces.reduce((s, p) => s + polygonArea(p), 0);
  return { kind: 'cut', pieces, cut: met, slivers: Math.max(0, ringArea(open(slab)) - kept - met) };
}

/** How much of a well slabs cover, as a share of the well. */
export function coverShare(well: MultiPolygon, covers: readonly MultiPolygon[]): number {
  const w = area(well);
  return w > 0 ? area(intersection(well, union(covers))) / w : 0;
}
