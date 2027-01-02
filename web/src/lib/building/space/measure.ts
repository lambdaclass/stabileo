import { add, cross, dot, length, sub, unit, type Vec3 } from '../solids';
import type { Bolt } from '../steel/types';

export type Snap = 'corner' | 'middle' | 'edge' | 'bolt' | 'face';
export interface Mark { at: Vec3; snap: Snap; /** Outward from the face it is on. */ n: Vec3 }
export interface Measure { a: Mark; b: Mark }
/** What is seen of a place: where it is on screen, in pixels. */
export type Seen = (q: Vec3) => readonly [number, number];

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The place meant by a tap on a face: the axis of a bolt there, else the nearest corner, the middle of an edge or the edge itself, within `reach` pixels. */
export function snapped(hit: Vec3, n: Vec3, triangle: readonly [Vec3, Vec3, Vec3], edges: readonly (readonly [Vec3, Vec3])[], bolts: readonly Bolt[], seen: Seen, reach: number): Mark {
  const [hx, hy] = seen(hit), off = (q: Vec3) => { const [x, y] = seen(q); return Math.hypot(x - hx, y - hy); };
  const axis = bolts.flatMap((b) => { const k = dot(b.n, n); if (Math.abs(k) < 0.7) return []; const at = add(b.at, scaled(b.n, dot(sub(hit, b.at), n) / k)); return Math.abs(dot(sub(hit, b.at), b.n)) < b.grip + b.d * 2 ? [{ at, far: off(at), r: length(sub(at, hit)), d: b.d }] : []; })
    .filter((q) => q.r < q.d || q.far <= reach).sort((p, q) => p.far - q.far)[0];
  if (axis) return { at: axis.at, snap: 'bolt', n };
  const near = <T extends { far: number }>(list: T[]): T | undefined => list.filter((q) => q.far <= reach).sort((p, q) => p.far - q.far)[0];
  const ends = edges.length ? edges.flat() : [...triangle], corner = near(ends.map((at) => ({ at, far: off(at) })));
  if (corner) return { at: corner.at, snap: 'corner', n };
  const sides = edges.length ? edges : ([[triangle[0], triangle[1]], [triangle[1], triangle[2]], [triangle[2], triangle[0]]] as const);
  const middle = near(sides.map(([a, b]) => { const at = mix(a, b, 0.5); return { at, far: off(at) }; }));
  if (middle) return { at: middle.at, snap: 'middle', n };
  const edge = near(sides.map(([a, b]) => { const d = sub(b, a), L2 = dot(d, d) || 1, at = mix(a, b, Math.min(1, Math.max(0, dot(sub(hit, a), d) / L2))); return { at, far: off(at) }; }));
  return edge ? { at: edge.at, snap: 'edge', n } : { at: hit, snap: 'face', n };
}
const scaled = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];

/** The straight distance, what of it is level and what is height; and between two faces that look along one line, how far apart they are. */
export function measured(m: Measure): { d: number; level: number; rise: number; apart?: number } {
  const v = sub(m.b.at, m.a.at), parallel = length(cross(unit(m.a.n), unit(m.b.n))) < 0.02;
  const apart = Math.abs(dot(v, unit(m.a.n)));
  return { d: length(v), level: Math.hypot(v[0], v[1]), rise: Math.abs(v[2]), ...(parallel && apart > 5e-4 && m.a.snap === 'face' && m.b.snap === 'face' ? { apart } : {}) };
}

/** The outline of the flat face that a triangle is part of, out of the triangles `from` to `to` of a soup. */
export function faceEdges(position: ArrayLike<number>, from: number, to: number, triangle: number): Array<[Vec3, Vec3]> {
  const at = (t: number, k: number): Vec3 => { const i = (t * 3 + k) * 3; return [position[i]!, position[i + 1]!, position[i + 2]!]; };
  const normal = (t: number): Vec3 => unit(cross(sub(at(t, 1), at(t, 0)), sub(at(t, 2), at(t, 0)))), n = normal(triangle), h = dot(n, at(triangle, 0)), key = (q: Vec3) => q.map((v) => Math.round(v * 1e4)).join(','), seen = new Map<string, { e: [Vec3, Vec3]; times: number }>();
  for (let t = from; t < to; t++) {
    if (t !== triangle && (Math.abs(dot(at(t, 0), n) - h) > 1e-4 || Math.abs(dot(at(t, 1), n) - h) > 1e-4 || Math.abs(dot(at(t, 2), n) - h) > 1e-4)) continue;
    for (let k = 0; k < 3; k++) { const a = at(t, k), b = at(t, (k + 1) % 3), id = [key(a), key(b)].sort().join('|'), had = seen.get(id); if (had) had.times++; else seen.set(id, { e: [a, b], times: 1 }); }
  }
  return [...seen.values()].filter((q) => q.times === 1).map((q) => q.e);
}
