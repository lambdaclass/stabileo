import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import { flightCorners3, type CirculationLayout } from '../../model/building/circulation';

/** Shared area under which a slab only touches a stair well along its edge, m². */
const TOUCH = 0.15;
/** A piece of slab left beside a well narrower than this is a sliver, left out with the well, m. */
const NARROWEST = 0.4;

function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}

function ringLength(r: Ring): number {
  let n = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i]!, q = r[(i + 1) % r.length]!; n += Math.hypot(q[0] - p[0], q[1] - p[1]); }
  return n;
}

const polygonArea = (p: Polygon) => ringArea(p[0]!) - p.slice(1).reduce((s, h) => s + ringArea(h), 0);
const area = (m: MultiPolygon) => m.reduce((s, p) => s + polygonArea(p), 0);
const open = (r: Ring): Ring => (r.length > 1 && r[0]![0] === r[r.length - 1]![0] && r[0]![1] === r[r.length - 1]![1] ? r.slice(0, -1) : r);

/** The plan a stair climbs through, its flights and landings, as laid out. */
export function wellOfLayout(layout: CirculationLayout, width: number): MultiPolygon {
  const parts: Polygon[] = [
    ...layout.flights.map((f) => [flightCorners3(f, width).map((c) => [c.x, c.y] as [number, number])]),
    ...layout.landings.flatMap((l) => l.parts.map((p) => [p.map((c) => [c.x, c.y] as [number, number])])),
  ];
  if (!parts.length) return [];
  return polygonClipping.union(parts[0]!, ...parts.slice(1));
}

export function wellOfBox(b: { min: [number, number]; max: [number, number] }): MultiPolygon {
  return [[[[b.min[0], b.min[1]], [b.max[0], b.min[1]], [b.max[0], b.max[1]], [b.min[0], b.max[1]]]]];
}

export function sharedArea(slab: Ring, well: MultiPolygon): number {
  return well.length ? area(polygonClipping.intersection([slab], well)) : 0;
}

/**
 * A slab outline with the stair wells it covers taken out, so nobody climbing meets it overhead:
 * `whole` when it only touches them, `open` when nothing but slivers stays, `pieces` the outlines
 * left, `hole` when a well lies inside it with slab all round, which one outline cannot leave open.
 */
export type WellCut = { kind: 'whole' } | { kind: 'open' } | { kind: 'pieces'; pieces: Ring[] } | { kind: 'hole' };

/**
 * A rectangular part of a well grown to the slab's edge on each side where less than `NARROWEST` of
 * slab would stay: the strip a wall's thickness wide between a stairwell and its beams goes with it.
 */
function toEdges(well: MultiPolygon, slab: Ring): MultiPolygon {
  const xs = slab.map((p) => p[0]), ys = slab.map((p) => p[1]);
  const [sx0, sx1, sy0, sy1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return well.map((poly) => {
    const r = poly[0]!, px = r.map((p) => p[0]), py = r.map((p) => p[1]);
    let [x0, x1, y0, y1] = [Math.min(...px), Math.max(...px), Math.min(...py), Math.max(...py)];
    if (poly.length > 1 || polygonArea(poly) < 0.95 * (x1 - x0) * (y1 - y0)) return poly;
    if (x0 - sx0 < NARROWEST) x0 = Math.min(x0, sx0) - 1e-6;
    if (sx1 - x1 < NARROWEST) x1 = Math.max(x1, sx1) + 1e-6;
    if (y0 - sy0 < NARROWEST) y0 = Math.min(y0, sy0) - 1e-6;
    if (sy1 - y1 < NARROWEST) y1 = Math.max(y1, sy1) + 1e-6;
    return [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]];
  });
}

export function cutWells(slab: Ring, wells: readonly MultiPolygon[]): WellCut {
  const over = wells.filter((w) => sharedArea(slab, w) > TOUCH).map((w) => toEdges(w, slab));
  if (!over.length) return { kind: 'whole' };
  const left = polygonClipping.difference([slab], ...over).filter((p) => {
    const a = polygonArea(p);
    return a > 1e-6 && (2 * a) / ringLength(p[0]!) >= NARROWEST;
  });
  if (!left.length) return { kind: 'open' };
  if (left.some((p) => p.length > 1)) return { kind: 'hole' };
  return { kind: 'pieces', pieces: left.map((p) => open(p[0]!)) };
}
