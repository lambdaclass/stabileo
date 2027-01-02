import type { PlanPoint } from './punching-cut';
import type { ColumnSide, ContourEdge, EdgeDistances } from './slab-free-edge';

/** An opening of the slab as a column sees it, in the column's own axes about its centre, m. */
export interface SlabOpening {
  outline: PlanPoint[];
  /** Whether it reaches into the strip between the column and the next one. */
  inStrip: boolean;
  /** The opening's straight edges the joint stands on, along the side of the column they face. */
  edges?: Array<{ side: ColumnSide; from: number; to: number }>;
}

interface Standing { at: PlanPoint; b: number; h: number; centre?: PlanPoint; turn?: number }
export interface HoleLoop { outline: PlanPoint[]; z: number[] }

const TOUCH = 1e-3;
/** Floors a ramp joins into one slab lie over each other in plan, m. */
const SAME_FLOOR = 0.6;
/** ACI 318-08 §13.2.1 and the codes that follow it: a quarter of the shorter span on each side of the columns' line. */
const STRIP = 0.25;
const STRAIGHT = Math.cos(Math.PI / 90);

const nearest = (p: PlanPoint, a: PlanPoint, b: PlanPoint): number => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const sidesOf = (outline: readonly PlanPoint[]) => outline.map((a, i) => [a, outline[(i + 1) % outline.length]!] as const);
const contains = (outline: readonly PlanPoint[], p: PlanPoint) => sidesOf(outline).filter(([a, b]) => a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y)).length % 2 === 1;
const crosses = (a: PlanPoint, b: PlanPoint, c: PlanPoint, d: PlanPoint) => {
  const turn = (p: PlanPoint, q: PlanPoint, r: PlanPoint) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
};
/** The distance between an opening and a polyline, zero where they overlap. */
function apart(outline: readonly PlanPoint[], line: ReadonlyArray<readonly [PlanPoint, PlanPoint]>): number {
  if (line.some(([a]) => contains(outline, a))) return 0;
  return Math.min(...sidesOf(outline).flatMap(([p, q]) => line.map(([a, b]) => (crosses(p, q, a, b) ? 0 : Math.min(nearest(p, a, b), nearest(q, a, b), nearest(a, p, q), nearest(b, p, q))))));
}

/** Whether an opening reaches into the strip `half` wide on each side of the line between two columns, no farther than either. */
function inStripOf(outline: readonly PlanPoint[], a: PlanPoint, b: PlanPoint, half: number): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y), u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, w = half - TOUCH;
  const strip = ([[0, w], [0, -w], [l - TOUCH, -w], [l - TOUCH, w]] as const).map(([s, t]) => ({ x: a.x + s * u.x - t * u.y, y: a.y + s * u.y + t * u.x }));
  return contains(strip, outline[0]!) || apart(outline, sidesOf(strip)) === 0;
}

const loops = new WeakMap<readonly ContourEdge[], HoleLoop[]>();
/** The closed loops a slab's contour leaves inside it, each with the heights it runs at. */
export function holeLoops(contour: readonly ContourEdge[]): HoleLoop[] {
  const known = loops.get(contour);
  if (known) return known;
  const meets = (p: PlanPoint, q: PlanPoint) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01;
  const made: Array<HoleLoop & { end: PlanPoint }> = [];
  for (const e of contour) {
    if (e.rim) continue;
    const last = made.at(-1);
    let loop = last && meets(last.end, e.a) && !meets(last.end, last.outline[0]!) ? last : null;
    if (!loop) made.push(loop = { outline: [], z: [], end: e.b });
    loop.outline.push({ x: e.a.x, y: e.a.y });
    if (e.a.z !== undefined) loop.z.push(e.a.z);
    loop.end = e.b;
  }
  const out = made.filter((l) => l.outline.length >= 3).map(({ outline, z }) => ({ outline, z }));
  loops.set(contour, out);
  return out;
}

/** The columns next to one, the nearest each way of the grid the closest of them sets, and how wide the strips to them are on each side, m. */
function stripsFrom(at: PlanPoint, columns: readonly PlanPoint[]): { to: PlanPoint[]; half: number } {
  const others = columns.map((c) => ({ c, l: Math.hypot(c.x - at.x, c.y - at.y) })).filter((k) => k.l > TOUCH).sort((p, q) => p.l - q.l);
  const first = others[0];
  if (!first) return { to: [], half: 0 };
  const u = { x: (first.c.x - at.x) / first.l, y: (first.c.y - at.y) / first.l };
  const ways: Array<(typeof others)[number] | undefined> = [undefined, undefined, undefined, undefined];
  for (const k of others) {
    const along = (k.c.x - at.x) * u.x + (k.c.y - at.y) * u.y, across = (k.c.y - at.y) * u.x - (k.c.x - at.x) * u.y;
    const way = Math.abs(along) >= Math.abs(across) ? (along > 0 ? 0 : 1) : across > 0 ? 2 : 3;
    ways[way] ??= k;
  }
  const span = (p: number, q: number) => Math.max(ways[p]?.l ?? 0, ways[q]?.l ?? 0), l1 = span(0, 1), l2 = span(2, 3);
  return { to: ways.flatMap((k) => (k ? [k.c] : [])), half: STRIP * Math.min(l1, l2 || l1) };
}

/** The straight edges of an opening a joint stands on, in the column's axes. */
function edgesUnder(outline: readonly PlanPoint[], node: PlanPoint): NonNullable<SlabOpening['edges']> {
  const sides = sidesOf(outline), n = sides.length, way = (k: number) => { const [a, b] = sides[(k + n) % n]!, l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; };
  const straight = (i: number, k: number) => way(i).x * way(k).x + way(i).y * way(k).y >= STRAIGHT;
  const found: NonNullable<SlabOpening['edges']> = [];
  sides.forEach(([a, b], i) => {
    if (nearest(node, a, b) >= TOUCH) return;
    let first = i, last = i;
    while (last - first < n - 1 && straight(i, first - 1)) first--;
    while (last - first < n - 1 && straight(i, last + 1)) last++;
    const d = way(i), p = sides[(first + n) % n]![0], q = sides[last % n]![1], alongY = Math.abs(d.y) >= Math.abs(d.x);
    const side: ColumnSide = alongY ? (d.y > 0 ? 'px' : 'nx') : d.x > 0 ? 'ny' : 'py';
    const [from, to] = (alongY ? [p.y, q.y] : [p.x, q.x]).sort((s, t) => s - t) as [number, number];
    if (!found.some((e) => e.side === side && Math.abs(e.from - from) < TOUCH)) found.push({ side, from, to });
  });
  return found;
}

/** The openings of a joint's slab, whatever their distance: how near one has to be is each code's. */
export function openingsAt(joint: Standing, holes: readonly HoleLoop[], o: { z?: number; columns?: readonly PlanPoint[] } = {}): SlabOpening[] {
  if (!holes.length) return [];
  const c = joint.centre ?? joint.at, a = ((joint.turn ?? 0) * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const own = (p: PlanPoint) => ({ x: (p.x - c.x) * cos + (p.y - c.y) * sin, y: -(p.x - c.x) * sin + (p.y - c.y) * cos });
  const strips = stripsFrom(joint.at, o.columns ?? []);
  return holes.flatMap(({ outline: plan, z }) => {
    if (o.z !== undefined && z.length && !z.some((k) => Math.abs(k - o.z!) <= SAME_FLOOR)) return [];
    const outline = plan.map(own), edges = edgesUnder(outline, own(joint.at));
    return [{ outline, inStrip: strips.to.some((k) => inStripOf(plan, joint.at, k, strips.half)), ...(edges.length ? { edges } : {}) }];
  });
}

/** The joint with the openings of its slab. */
export function withSlabOpenings<T extends Standing>(joint: T, contour: readonly ContourEdge[], o: { z?: number; columns?: readonly PlanPoint[] } = {}): T & { openings?: SlabOpening[] } {
  const openings = openingsAt(joint, holeLoops(contour), o);
  return openings.length ? { ...joint, openings } : joint;
}

/** The clear distance from a column's faces to an opening. */
export function gapTo(b: number, h: number, outline: readonly PlanPoint[]): number {
  if (outline.some((p) => Math.abs(p.x) <= b / 2 && Math.abs(p.y) <= h / 2)) return 0;
  return apart(outline, sidesOf([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: (i! * b) / 2, y: (j! * h) / 2 }))));
}

/** The joint with only the openings a code takes off its perimeter: those within `reach` of the column, and those in its strips where the code counts them. */
export function withinReach<T extends { b: number; h: number; openings?: readonly SlabOpening[] }>(joint: T, reach: number, strips = false): T {
  if (!joint.openings?.length) return joint;
  const near = joint.openings.filter((k) => (strips && k.inStrip) || gapTo(joint.b, joint.h, k.outline) <= reach + 1e-9);
  if (near.length === joint.openings.length) return joint;
  const { openings: _all, ...rest } = joint;
  return (near.length ? { ...rest, openings: near } : rest) as T;
}

/**
 * The openings whose tangents cut the perimeter `off` from a column. One as wide as that perimeter
 * the joint stands on is a free edge, which the sides run out to (NSR-10 Fig. CR11.11.6(c)).
 */
export function cuttingOpenings(openings: readonly SlabOpening[] | undefined, open: EdgeDistances, b: number, h: number, off: number): PlanPoint[][] {
  const freeEdge = (k: SlabOpening) => !!k.edges?.some((e) => { const across = (e.side === 'px' || e.side === 'nx' ? h : b) / 2 + off; return open[e.side] !== undefined && e.from <= TOUCH - across && e.to >= across - TOUCH; });
  return (openings ?? []).filter((k) => !freeEdge(k)).map((k) => k.outline);
}
