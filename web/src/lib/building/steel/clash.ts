import type { XY } from '../../engine/physical/physical-frame';
import { cross, dot, length, triangulate, type Vec3 } from '../solids';
import { extentOf, fromPlate, solidOf, standsAt, along, wallsOfBar, type FabBar, type Plate } from './fab';
import type { SteelModel } from './types';

/** A convex piece of steel, by its corners and the directions its faces and its edges have. */
export interface Body { owner: string; pts: Vec3[]; normals: Vec3[]; ways: Vec3[]; lo: Vec3; hi: Vec3; thin: number }
/** Two pieces that take the same place: how deep, and about where. */
export interface SteelClash { a: string; b: string; at: Vec3; depth: number }
/** What a shop leaves between pieces is not a clash, m. */
export const TOUCH = 0.002;

const turns = (r: readonly XY[]): number[] => r.map((a, i) => { const b = r[(i + 1) % r.length]!, c = r[(i + 2) % r.length]!; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
const convex = (r: readonly XY[]): boolean => { const t = turns(r); return t.every((v) => v > -1e-9) || t.every((v) => v < 1e-9); };
export function body(owner: string, p: Plate, ring: readonly XY[]): Body {
  const pts = ring.flatMap((q) => [fromPlate(p, q, -p.t / 2), fromPlate(p, q, p.t / 2)]), ways: Vec3[] = [], normals: Vec3[] = [p.n];
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (l < 1e-6) return; const w: Vec3 = along([0, 0, 0], [p.u, x / l], [p.v, y / l]); if (ways.some((o) => Math.abs(dot(o, w)) > 0.9999)) return; ways.push(w); normals.push(cross(w, p.n)); });
  return { owner, pts, normals, ways: [...ways, p.n], ...bounds(pts), thin: p.t };
}
const bounds = (pts: readonly Vec3[]) => ({ lo: [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!))) as Vec3, hi: [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!))) as Vec3 });
export function bodiesOf(owner: string, p: Plate): Body[] {
  if (p.outline.length < 3) return [];
  if (convex(p.outline)) return [body(owner, p, p.outline)];
  return triangulate(solidOf(p)).triangles.map((t) => body(owner, p, t.map((i) => p.outline[i]!)));
}
export function barBodies(b: FabBar): Body[] {
  const walls = wallsOfBar(b);
  if (walls.length) return walls.flatMap((w) => bodiesOf(b.id, w));
  const [s0, s1] = extentOf(b), { y0, y1, z0, z1 } = b.profile, o = along(standsAt(b), [b.x, (s0 + s1) / 2], [b.y, (y0 + y1) / 2], [b.z, (z0 + z1) / 2]), round = b.profile.shape === 'tube', k = round ? 0.924 : 1;
  return [body(b.id, { o, u: b.x, v: b.y, n: b.z, t: (z1 - z0) * k, outline: [], bores: [] }, [[(s0 - s1) / 2, (-(y1 - y0) / 2) * k], [(s1 - s0) / 2, (-(y1 - y0) / 2) * k], [(s1 - s0) / 2, ((y1 - y0) / 2) * k], [(s0 - s1) / 2, ((y1 - y0) / 2) * k]])];
}
const span = (pts: readonly Vec3[], n: Vec3): [number, number] => { let a = Infinity, b = -Infinity; for (const p of pts) { const d = dot(p, n); if (d < a) a = d; if (d > b) b = d; } return [a, b]; };
/** How deep two convex pieces are one in the other, none where a plane parts them. */
export function depthOf(a: Body, b: Body): number {
  let least = Infinity;
  const test = (n: Vec3): boolean => { const [p, q] = span(a.pts, n), [r, s] = span(b.pts, n), d = Math.min(q - r, s - p); if (d <= TOUCH) return false; if (d < least) least = d; return true; };
  for (const n of a.normals) if (!test(n)) return 0;
  for (const n of b.normals) if (!test(n)) return 0;
  for (const u of a.ways) for (const v of b.ways) { const c = cross(u, v), l = length(c); if (l > 1e-3 && !test([c[0] / l, c[1] / l, c[2] / l])) return 0; }
  return least;
}

/** Every two pieces that overlap: bars with bars, and the parts of a joint with what it does not hold. */
export function steelClashes(m: SteelModel): SteelClash[] {
  const list: Body[] = [];
  for (const b of m.bars.values()) list.push(...barBodies(b));
  for (const j of m.joints) for (const p of j.parts) if (p.kind !== 'grout' && p.kind !== 'tongue') list.push(...bodiesOf(j.id, p));
  list.sort((p, q) => p.lo[0] - q.lo[0]);
  const found = new Map<string, SteelClash>();
  let live: Body[] = [];
  for (const a of list) {
    live = live.filter((o) => o.hi[0] > a.lo[0] + TOUCH);
    for (const b of live) {
      if (a.owner === b.owner || a.hi[1] < b.lo[1] + TOUCH || b.hi[1] < a.lo[1] + TOUCH || a.hi[2] < b.lo[2] + TOUCH || b.hi[2] < a.lo[2] + TOUCH) continue;
      const d = depthOf(a, b);
      if (d <= TOUCH) continue;
      const [p, q] = a.owner < b.owner ? [a.owner, b.owner] : [b.owner, a.owner], key = `${p}|${q}`, had = found.get(key);
      if (!had || had.depth < d) found.set(key, { a: p, b: q, depth: d, at: [0, 1, 2].map((k) => (Math.max(a.lo[k]!, b.lo[k]!) + Math.min(a.hi[k]!, b.hi[k]!)) / 2) as Vec3 });
    }
    live.push(a);
  }
  return [...found.values()].sort((p, q) => q.depth - p.depth);
}
