import { CUT_TOL } from './cut-members';
import type { Vec3 } from './affine';

export type Line = readonly [Vec3, Vec3];

const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const along = ([a, b]: Line, t: number): Vec3 => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];

/** What the engine allows a cut to be off its member for rounding alone, m. */
const rounding = (p: Vec3, [a, b]: Line) => Number.EPSILON * 4 * Math.max(...[...p, ...a, ...b].map(Math.abs));

/** Where a point falls along a line, as a share of it, and how far off it is, m. */
function offLine(p: Vec3, line: Line): { t: number; off: number } | null {
  const d = sub(line[1], line[0]), L2 = dot(d, d);
  if (!(L2 > 0)) return null;
  const t = dot(sub(p, line[0]), d) / L2;
  return { t, off: Math.hypot(...sub(p, along(line, t))) };
}

/** Where two lines meet, on the first; null for two that run together. */
function meeting(p: Line, q: Line): Vec3 | null {
  const u = sub(p[1], p[0]), v = sub(q[1], q[0]), w = sub(p[0], q[0]), uu = dot(u, u), vv = dot(v, v), uv = dot(u, v), det = uu * vv - uv * uv;
  return det > 1e-6 * uu * vv ? along(p, (uv * dot(v, w) - vv * dot(u, w)) / det) : null;
}

/** A point within `tol` of a side of an outline, on that side: as it is when only rounding keeps it off. Null away from them all. */
export function onSide(p: Vec3, sides: readonly Line[], tol: number): Vec3 | null {
  for (const side of sides) {
    const at = offLine(p, side);
    if (!at || at.off > tol) continue;
    const q = along(side, Math.min(1, Math.max(0, at.t)));
    if (Math.hypot(...sub(q, p)) <= 2 * tol) return at.off <= rounding(p, side) ? p : q;
  }
  return null;
}

/**
 * A point of a mesh on the members it is about to cut, or where two of them cross. A hair off a
 * member, its pieces no longer run along it and its loads cannot be shared between them. A member
 * that leaves the plane of the mesh does not take the point with it.
 */
export function seatOnMembers(p: Vec3, members: readonly Line[], plane: { u: Vec3; v: Vec3 }): Vec3 {
  const normal = cross(plane.u, plane.v);
  const under = members.flatMap((line) => {
    const at = offLine(p, line), slack = rounding(p, line);
    if (!at || !(at.t > 0 && at.t < 1 && at.off <= CUT_TOL)) return [];
    const on = along(line, at.t);
    return Math.abs(dot(sub(on, p), normal)) <= slack ? [{ line, on, free: at.off > slack }] : [];
  });
  if (!under.some((m) => m.free)) return p;
  const [first, ...others] = under;
  for (const { line } of others) {
    const met = meeting(first!.line, line);
    if (met && Math.hypot(...sub(met, p)) <= 2 * CUT_TOL) return met;
  }
  return first!.on;
}
