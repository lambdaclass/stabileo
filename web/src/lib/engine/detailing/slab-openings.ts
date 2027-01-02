import { clipHalfPlane } from '../shell-load-integration';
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

/** ACI 318-08 §13.6.1.4: a column off a line of columns by no more than this share of the span still stands on it. */
const IN_LINE = 0.1;
/** How far past square, as a cosine, the corners of a panel may see the two across it. */
const SQUARE = Math.cos((80 * Math.PI) / 180);

/**
 * The columns a strip runs to from one, and half its width, m: every one with none on the line before
 * it, but those across a panel, whose line passes between two others. A column off the line hides no
 * other. Half the width is a quarter of that span or of the widest across it, whichever is less.
 */
function stripsFrom(at: PlanPoint, columns: readonly PlanPoint[]): Array<{ to: PlanPoint; half: number }> {
  const others = columns.map((to) => ({ to, x: to.x - at.x, y: to.y - at.y, l: Math.hypot(to.x - at.x, to.y - at.y) })).filter((k) => k.l > TOUCH).sort((p, q) => p.l - q.l);
  const next = others.filter((k, i) => {
    let left = false, right = false;
    for (let j = 0; j < i; j++) {
      const p = others[j]!, along = (p.x * k.x + p.y * k.y) / k.l, across = (k.x * p.y - k.y * p.x) / k.l, far = Math.hypot(k.l - along, across);
      if (along <= 0 || along >= k.l) continue;
      if (Math.abs(across) <= IN_LINE * p.l) return false;
      if (along * (k.l - along) - across * across < -SQUARE * p.l * far) continue;
      if (across > 0) left = true; else right = true;
      if (left && right) return false;
    }
    return true;
  });
  return next.map((k) => {
    const over = Math.max(0, ...next.filter((p) => Math.abs(p.x * k.x + p.y * k.y) < Math.abs(k.x * p.y - k.y * p.x)).map((p) => p.l));
    return { to: k.to, half: STRIP * Math.min(k.l, over || k.l) };
  });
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
    return [{ outline, inStrip: strips.some((k) => inStripOf(plan, joint.at, k.to, k.half)), ...(edges.length ? { edges } : {}) }];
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

/** What openings take of the slab inside a control section of sides bx by hy about its column, which carries no load, m². */
export function openArea(openings: ReadonlyArray<readonly PlanPoint[]> | undefined, bx: number, hy: number, open: EdgeDistances = {}): number {
  const { px = bx / 2, nx = bx / 2, py = hy / 2, ny = hy / 2 } = open;
  return (openings ?? []).reduce((sum, outline) => {
    const inside = [([x]: [number, number]) => px - x, ([x]: [number, number]) => x + nx, ([, y]: [number, number]) => py - y, ([, y]: [number, number]) => y + ny]
      .reduce((poly, g) => clipHalfPlane(poly, g), outline.map((p): [number, number] => [p.x, p.y]));
    return sum + Math.abs(inside.reduce((s, [x, y], i) => { const [u, v] = inside[(i + 1) % inside.length]!; return s + x * v - u * y; }, 0)) / 2;
  }, 0);
}
