/**
 * The order a vector figure paints its faces in, far to near. A face whose outward normal looks
 * away from the eye is the back of a solid and never seen, so it is left out. Of two faces whose
 * pictures overlap, the one behind the other's plane is painted first; sorting by the depth of
 * each face's middle alone gets that wrong for a long face beside a small one, as a chord beside
 * its gusset. Faces that cross each other's planes, and the faces of a figure too large to compare
 * pair by pair, keep the order of their middles.
 */
import type { Vec3 } from '../../connection/fe/types';

export interface Paintable {
  points: Vec3[];
  /** Outward, for a face of a closed solid: one looking away from the eye is not painted. */
  normal?: Vec3;
}

type Point = [number, number];

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Closer than this to a plane, a point is on it, m. */
const ON_PLANE = 1e-6;
/** Above this many faces the pairs are not compared, and the figure is ordered by middles. */
const MOST_COMPARED = 2500;

function newell(points: Vec3[]): Vec3 {
  const n: Vec3 = [0, 0, 0];
  for (let k = 0; k < points.length; k++) {
    const a = points[k]!, b = points[(k + 1) % points.length]!;
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}

const turn = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function crosses(p: Point, q: Point, r: Point, s: Point): boolean {
  const e = 1e-9;
  const d1 = turn(r, s, p), d2 = turn(r, s, q), d3 = turn(p, q, r), d4 = turn(p, q, s);
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

function inside(p: Point, ring: Point[]): boolean {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Whether two pictures share some area: an edge of one crosses one of the other, or a point just inside one lies in the other. */
function overlap(a: Point[], b: Point[]): boolean {
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (crosses(a[i]!, a[(i + 1) % a.length]!, b[j]!, b[(j + 1) % b.length]!)) return true;
  const within = (ring: Point[], other: Point[]) => {
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    return ring.some(([x, y]) => inside([x + (cx - x) * 1e-3, y + (cy - y) * 1e-3], other));
  };
  return within(a, b) || within(b, a);
}

/**
 * The faces to paint, by index, in the order to paint them: `toward` points from the figure to
 * the eye, `toScreen` gives where a point falls on the figure.
 */
export function paintOrder(faces: readonly Paintable[], toward: Vec3, toScreen: (p: Vec3) => Point): number[] {
  const seen = faces.map((_, i) => i).filter((i) => { const n = faces[i]!.normal; return !n || dot(n, toward) > -1e-9; });
  const depth = faces.map((f) => f.points.reduce((s, p) => s + dot(p, toward), 0) / Math.max(f.points.length, 1));
  const byDepth = (a: number, b: number) => depth[a]! - depth[b]!;
  if (seen.length > MOST_COMPARED) return seen.sort(byDepth);

  const pictures = new Map<number, Point[]>(), boxes = new Map<number, [number, number, number, number]>(), planes = new Map<number, { n: Vec3; d: number }>();
  for (const i of seen) {
    const f = faces[i]!, pic = f.points.map(toScreen);
    pictures.set(i, pic);
    boxes.set(i, [Math.min(...pic.map((p) => p[0])), Math.min(...pic.map((p) => p[1])), Math.max(...pic.map((p) => p[0])), Math.max(...pic.map((p) => p[1]))]);
    if (f.points.length < 3) continue;
    let n = newell(f.points);
    const size = Math.hypot(...n);
    if (size < 1e-15) continue;
    n = [n[0] / size, n[1] / size, n[2] / size];
    if (dot(n, toward) < 0) n = [-n[0], -n[1], -n[2]];
    planes.set(i, { n, d: dot(n, f.points[0]!) });
  }
  /** -1 when `b` lies wholly behind the plane of `a`, 1 wholly in front of it, 0 when it crosses it or lies on it. */
  const side = (a: number, b: number): number => {
    const plane = planes.get(a);
    if (!plane) return 0;
    let ahead = false, behind = false;
    for (const p of faces[b]!.points) {
      const s = dot(plane.n, p) - plane.d;
      if (s > ON_PLANE) ahead = true; else if (s < -ON_PLANE) behind = true;
    }
    return ahead === behind ? 0 : ahead ? 1 : -1;
  };

  const after = new Map<number, number[]>(seen.map((i) => [i, []]));
  const waiting = new Map<number, number>(seen.map((i) => [i, 0]));
  const first = (a: number, b: number) => { after.get(a)!.push(b); waiting.set(b, waiting.get(b)! + 1); };
  for (let x = 0; x < seen.length; x++) {
    const i = seen[x]!, bi = boxes.get(i)!;
    for (let y = x + 1; y < seen.length; y++) {
      const j = seen[y]!, bj = boxes.get(j)!;
      if (bi[2] <= bj[0] + 0.25 || bj[2] <= bi[0] + 0.25 || bi[3] <= bj[1] + 0.25 || bj[3] <= bi[1] + 0.25) continue;
      if (!overlap(pictures.get(i)!, pictures.get(j)!)) continue;
      const ji = side(i, j);
      if (ji < 0) { first(j, i); continue; }
      if (ji > 0) { first(i, j); continue; }
      const ij = side(j, i);
      if (ij < 0) first(i, j); else if (ij > 0) first(j, i);
    }
  }

  const order: number[] = [];
  const left = new Set(seen);
  while (left.size) {
    let pick = -1;
    for (const i of left) if (waiting.get(i) === 0 && (pick < 0 || depth[i]! < depth[pick]!)) pick = i;
    if (pick < 0) for (const i of left) if (pick < 0 || depth[i]! < depth[pick]!) pick = i;
    left.delete(pick);
    order.push(pick);
    for (const k of after.get(pick)!) waiting.set(k, waiting.get(k)! - 1);
  }
  return order;
}
