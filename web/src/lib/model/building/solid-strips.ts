/**
 * The solid strips of a ribbed slab over what carries it: the slab at its whole depth to each side
 * of every beam and wall on its level, from their faces, where it holds no ribs. They are zones of
 * its plate (`PlateSurface.zones`), disjoint, clear of its openings and of its solid heads. Pure.
 */
import polygonClipping, { type MultiPolygon, type Polygon, type Ring } from 'polygon-clipping';
import type { P2 } from './draw-on-plan';

export type Outline = Array<[number, number]>;
/** A beam or a wall in plan: its axis and its width, m. */
export interface Band { A: P2; B: P2; width: number }

/** A piece smaller than this, m², or thinner than this, m, is what rounding leaves. */
const LEAST_AREA = 1e-3, LEAST_WIDTH = 5e-3;

const ringOf = (pts: readonly P2[]): Ring => pts.map((p) => [p.x, p.y]);
const outlineRing = (o: Outline): Ring => o.map(([x, y]) => [x, y]);

function twiceArea(ring: readonly (readonly [number, number])[]): number {
  return ring.reduce((t, [x, y], k) => { const [x1, y1] = ring[(k + 1) % ring.length]!; return t + x * y1 - x1 * y; }, 0);
}

export const outlineArea = (o: readonly (readonly [number, number])[]): number => Math.abs(twiceArea(o)) / 2;

function bandPolygon({ A, B, width }: Band, side: number): Polygon | null {
  const L = Math.hypot(B.x - A.x, B.y - A.y);
  if (L < 1e-6) return null;
  const w = width / 2 + side, n = { x: (-(B.y - A.y) / L) * w, y: ((B.x - A.x) / L) * w };
  return [ringOf([{ x: A.x + n.x, y: A.y + n.y }, { x: A.x - n.x, y: A.y - n.y }, { x: B.x - n.x, y: B.y - n.y }, { x: B.x + n.x, y: B.y + n.y }])];
}

/** The pieces of a polygon with openings in it, cut through each opening so that none has one. */
function simplePieces(p: Polygon): Ring[] {
  const hole = p[1];
  if (!hole) return [p[0]!];
  const xs = p[0]!.map(([x]) => x), ys = p[0]!.map(([, y]) => y), at = hole.reduce((t, [x]) => t + x, 0) / hole.length;
  const [x0, x1, y0, y1] = [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...ys) - 1, Math.max(...ys) + 1];
  const half = (a: number, b: number): Polygon => [[[a, y0], [b, y0], [b, y1], [a, y1]]];
  return [half(x0, at), half(at, x1)].flatMap((h) => polygonClipping.intersection([p], h).flatMap(simplePieces));
}

const r9 = (v: number) => Math.round(v * 1e9) / 1e9;

function tidy(ring: Ring): Outline | null {
  const pts = ring.map(([x, y]): [number, number] => [r9(x), r9(y)]);
  const open = pts.filter(([x, y], k) => { const [px, py] = pts[(k + pts.length - 1) % pts.length]!; return Math.hypot(x - px, y - py) > 1e-6; });
  const perimeter = open.reduce((t, [x, y], k) => { const [x1, y1] = open[(k + 1) % open.length]!; return t + Math.hypot(x1 - x, y1 - y); }, 0);
  const area = outlineArea(open);
  return open.length >= 3 && area > LEAST_AREA && (2 * area) / perimeter > LEAST_WIDTH ? open : null;
}

const SAME = 1e-6;
const order = (a: Band, b: Band): number => [a.A.x - b.A.x, a.A.y - b.A.y, a.B.x - b.B.x, a.B.y - b.B.y, a.width - b.width].find((d) => Math.abs(d) > SAME) ?? 0;

/** These bands with the pieces of one straight beam joined end to end, in an order of their own: a mesh that cuts a beam leaves its strips as they were. */
export function wholeBands(bands: readonly Band[]): Band[] {
  const lines: Array<{ u: P2; o: P2; width: number; runs: Array<[number, number]> }> = [];
  for (const { A, B, width } of bands) {
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < SAME) continue;
    const way = B.x - A.x > SAME || (B.x - A.x > -SAME && B.y > A.y) ? 1 : -1, u = { x: (way * (B.x - A.x)) / L, y: (way * (B.y - A.y)) / L };
    const off = (l: { u: P2; o: P2 }, p: P2) => Math.abs(l.u.x * (p.y - l.o.y) - l.u.y * (p.x - l.o.x));
    let line = lines.find((l) => Math.abs(l.width - width) < SAME && off(l, A) < SAME && off(l, B) < SAME);
    if (!line) lines.push(line = { u, o: A, width, runs: [] });
    const { u: d, o } = line, at = (p: P2) => d.x * (p.x - o.x) + d.y * (p.y - o.y), [s, e] = [at(A), at(B)];
    line.runs.push([Math.min(s, e), Math.max(s, e)]);
  }
  return lines.flatMap(({ u, o, width, runs }) => {
    const joined: Array<[number, number]> = [];
    for (const [s, e] of runs.sort((p, q) => p[0] - q[0])) {
      const last = joined.at(-1);
      if (last && s <= last[1] + SAME) last[1] = Math.max(last[1], e); else joined.push([s, e]);
    }
    const on = (t: number): P2 => ({ x: o.x + t * u.x, y: o.y + t * u.y });
    return joined.map(([s, e]): Band => ({ A: on(s), B: on(e), width }));
  }).sort(order);
}

const boxOf = (pts: readonly P2[], by = 0) => ({ x0: Math.min(...pts.map((p) => p.x)) - by, x1: Math.max(...pts.map((p) => p.x)) + by, y0: Math.min(...pts.map((p) => p.y)) - by, y1: Math.max(...pts.map((p) => p.y)) + by });

/** The strips `side` m past the faces of `bands` inside a slab, as outlines that touch without overlapping each other, its `holes` or its `heads`. */
export function solidStrips(slab: { pts: readonly P2[]; holes?: ReadonlyArray<readonly P2[]> }, side: number, bands: readonly Band[], heads: readonly Outline[] = []): Outline[] {
  if (!(side > 0)) return [];
  let taken: MultiPolygon = heads.length ? polygonClipping.union(heads.map((h): Polygon => [outlineRing(h)])) : [];
  const holes = (slab.holes ?? []).map((h): Polygon => [ringOf(h)]);
  const inside: MultiPolygon = holes.length ? polygonClipping.difference([ringOf(slab.pts)], ...holes) : [[ringOf(slab.pts)]];
  const out: Outline[] = [], slabBox = boxOf(slab.pts);
  for (const band of bands) {
    const near = boxOf([band.A, band.B], band.width / 2 + side);
    if (near.x0 > slabBox.x1 || near.x1 < slabBox.x0 || near.y0 > slabBox.y1 || near.y1 < slabBox.y0) continue;
    const whole = bandPolygon(band, side);
    const over = whole ? polygonClipping.intersection(whole, inside) : [];
    const left = over.length && taken.length ? polygonClipping.difference(over, taken) : over;
    const strips = left.flatMap(simplePieces).map(tidy).filter((o): o is Outline => o !== null);
    if (!strips.length) continue;
    out.push(...strips);
    taken = polygonClipping.union(taken, left);
  }
  return out;
}

/** The sides of the area these zones cover together, where a mesh has to change thickness. */
export function outerSides(zones: readonly Outline[]): Array<[P2, P2]> {
  if (!zones.length) return [];
  return polygonClipping.union(zones.map((z): Polygon => [outlineRing(z)])).flat().flatMap((ring) =>
    ring.slice(0, -1).map(([x, y], k): [P2, P2] => { const [x1, y1] = ring[k + 1]!; return [{ x, y }, { x: x1, y: y1 }]; }));
}

/** How much of the region between `outer` and `holes` lies in these disjoint zones, m². */
export function areaInZones(outer: readonly P2[], holes: ReadonlyArray<readonly P2[]>, zones: readonly Outline[]): number {
  const region: MultiPolygon = holes.length ? polygonClipping.difference([ringOf(outer)], ...holes.map((h): Polygon => [ringOf(h)])) : [[ringOf(outer)]];
  return zones.reduce((t, z) => t + polygonClipping.intersection([outlineRing(z)], region).reduce((s, p) => s + p.reduce((q, ring, k) => q + (k ? -1 : 1) * outlineArea(ring), 0), 0), 0);
}
