import { add, cross, dot, sub, unit, type Vec3 } from '../solids';
import { light, pointOn, type Bar } from './bars';
import { acrossOf, flip, k3 } from './fab';
import { profileAt, reachAt, type Here } from './meet';
import { depthOf, widthOf, type Profile } from './profile';

/** The side of a bar that another one comes against: a flange from outside, or the web between the flanges. */
export interface Face { kind: 'flange' | 'web' | 'wall' | 'round'; n: Vec3; /** From the axis, m. */ d: number; t: number; /** Free width on it, m. */ w: number; /** How far the bar reaches that way, m. */ reach: number }

export function faceOf(h: Here, dir: Vec3): Face {
  const b = h.bar, p = profileAt(b, h.node), out = acrossOf(dir, b.x), a = dot(out, b.z), c = dot(out, b.y), side = (v: Vec3, k: number): Vec3 => (k < 0 ? flip(v) : v);
  if (p.shape === 'tube' || p.shape === 'other' || p.shape === 'bar') { const d = reachAt(h, out); return { kind: p.shape === 'tube' ? 'round' : 'wall', n: out, d, t: p.tw, w: Math.min(depthOf(p), widthOf(p)), reach: d }; }
  if (Math.abs(a) >= Math.abs(c)) { const d = a < 0 ? -p.z0 : p.z1, grow = ((a < 0 ? -b.end.z0 : b.end.z1) - (a < 0 ? -b.profile.z0 : b.profile.z1)) / b.length, flat = side(b.z, a), n = unit(sub(flat, k3(b.x, grow))); return { kind: p.shape === 'box' ? 'wall' : 'flange', n, d: d * dot(flat, n), t: p.tf, w: widthOf(p), reach: d }; }
  const n = side(b.y, c), reach = c < 0 ? -p.y0 : p.y1;
  if (p.shape === 'box') return { kind: 'wall', n, d: reach, t: p.tw, w: depthOf(p), reach };
  const web = p.walls.find((w) => w.role === 'web'), at = web ? Math.sign(c) * web.c[0] + p.tw / 2 : reach;
  return { kind: Math.abs(at - reach) < 1e-4 ? 'wall' : 'web', n, d: at, t: p.tw, w: depthOf(p) - 2 * p.tf, reach };
}
/** Where a bar's axis goes through a face of another at their node. */
export function onFace(h: Here, node: Vec3, f: Face): Vec3 { const k = f.d / Math.max(0.2, dot(h.out, f.n)); return add(node, k3(h.out, k)); }
/** A way up across a bar, its own where it has one. */
export const upOf = (b: Bar): Vec3 => (b.z[2] < -0.05 ? flip(b.z) : b.z);
export const axisAt = (h: Here): Vec3 => pointOn(h.bar, h.bar.at[h.bar.nodes.indexOf(h.node)]!);
export const profileHere = (h: Here): Profile => profileAt(h.bar, h.node);
/** Bars that are held by a plate in the plane they come in: angles, tubes, rods, and light channels of a truss. */
export const byGusset = (b: Bar): boolean => light(b.profile) || (b.pinned && b.profile.shape !== 'i');
/** The same plane has the same normal whichever way it was found. */
export function normalOf(a: Vec3, b: Vec3): Vec3 | null { const n = cross(a, b), l = Math.hypot(...n); if (l < 0.03) return null; const u = k3(n, 1 / l), k = [2, 1, 0].find((i) => Math.abs(u[i]!) > 0.3)!; return u[k]! < 0 ? flip(u) : u; }
export const gapTo = (a: Vec3, b: Vec3, n: Vec3): number => dot(sub(b, a), n);
export const bisector = (a: Vec3, b: Vec3): Vec3 => unit(sub(a, b));
