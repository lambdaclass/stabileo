/**
 * The walls of a member as planes in space, where the engine puts them (`fem/connection/section.rs`,
 * which a test holds this to): each wall's mid-plane, its normal, the line along its middle, how
 * wide it is and which of its faces is bare, the one nothing of the section stands on.
 */
import { PIPE_FACETS, add, dot, scale, sub, unit, type FeJointMember } from './layout-kit';
import type { FeSection, Vec3 } from './types';

type Line = { name: string; from: [number, number]; to: [number, number]; t: number };

/** The walls of a section along their mid-lines in its own y and z, as the engine lays them. */
export function sectionWalls(s: FeSection): Line[] {
  const wall = (name: string, from: [number, number], to: [number, number], t: number): Line => ({ name, from, to, t });
  switch (s.shape) {
    case 'i': { const z = (s.h - s.tf) / 2; return [wall('topFlange', [-s.b / 2, z], [s.b / 2, z], s.tf), wall('bottomFlange', [-s.b / 2, -z], [s.b / 2, -z], s.tf), wall('web', [0, -z], [0, z], s.tw)]; }
    case 'channel': {
      const z = (s.h - s.tf) / 2, reach = s.b - s.tw / 2, area = 2 * reach * s.tf + 2 * z * s.tw, back = -(reach * reach * s.tf) / area;
      return [wall('topFlange', [back, z], [back + reach, z], s.tf), wall('bottomFlange', [back, -z], [back + reach, -z], s.tf), wall('web', [back, -z], [back, z], s.tw)];
    }
    case 'angle': {
      const up = s.h - s.t / 2, out = s.b - s.t / 2, area = (up + out) * s.t, cy = (out * out * s.t) / (2 * area), cz = (up * up * s.t) / (2 * area);
      return [wall('leg', [-cy, -cz], [-cy, up - cz], s.t), wall('foot', [-cy, -cz], [out - cy, -cz], s.t)];
    }
    case 'tee': { const stem = s.h - s.tf / 2, area = s.b * s.tf + stem * s.tw, top = (stem * s.tw * stem) / (2 * area); return [wall('topFlange', [-s.b / 2, top], [s.b / 2, top], s.tf), wall('web', [0, top - stem], [0, top], s.tw)]; }
    case 'box': { const y = (s.b - s.t) / 2, z = (s.h - s.t) / 2; return [wall('topFlange', [-y, z], [y, z], s.t), wall('bottomFlange', [-y, -z], [y, -z], s.t), wall('leftWeb', [-y, -z], [-y, z], s.t), wall('rightWeb', [y, -z], [y, z], s.t)]; }
    case 'flat': return [wall('plate', [0, -s.b / 2], [0, s.b / 2], s.t)];
    case 'pipe': {
      const r = (s.d - s.t) / 2, at = (k: number): [number, number] => { const a = (2 * Math.PI * (k - 0.5)) / PIPE_FACETS; return [r * Math.cos(a), r * Math.sin(a)]; };
      return Array.from({ length: PIPE_FACETS }, (_, k) => wall(`facet${k + 1}`, at(k), at(k + 1), s.t));
    }
  }
}

export interface WallPlane {
  name: string;
  /** Unit normal of the wall. */
  normal: Vec3;
  /** The point of the wall's mid-line in the section through the node. */
  middle: Vec3;
  /** Unit vector across the wall, in its plane and square to the member. */
  across: Vec3;
  width: number;
  thickness: number;
  /** +1 or −1: the side, along `normal`, where the face is bare; 0 when the section stands on both faces. */
  bare: -1 | 0 | 1;
}

const TOUCHING = 1e-6;

/** The walls of member `m` as planes, its axis through `origin`. */
export function wallPlanes(m: Pick<FeJointMember, 'section' | 'axes'>, origin: Vec3): WallPlane[] {
  if (!m.section) return [];
  const lines = sectionWalls(m.section);
  const at = (p: [number, number]): Vec3 => add(add(origin, m.axes[1], p[0]), m.axes[2], p[1]);
  return lines.map((w) => {
    const a = at(w.from), b = at(w.to), along = sub(b, a);
    const across = unit(along), width = Math.hypot(...along);
    const local: [number, number] = [-(w.to[1] - w.from[1]) / width, (w.to[0] - w.from[0]) / width];
    const normal = unit(add(scale(m.axes[1], local[0]), scale(m.axes[2], local[1])));
    const middle = scale(add(a, b), 0.5);
    let plus = false, minus = false;
    for (const o of lines) {
      if (o === w) continue;
      for (const p of [o.from, o.to]) {
        const side = dot(sub(at(p), middle), normal);
        if (side > TOUCHING + w.t / 2) plus = true;
        if (side < -TOUCHING - w.t / 2) minus = true;
      }
    }
    const tee = m.section!.shape === 'tee' && w.name === 'web';
    const bare: -1 | 0 | 1 = lines.length === 1 || tee ? 1 : plus && minus ? 0 : plus ? -1 : minus ? 1 : 1;
    return { name: w.name, normal, middle, across, width, thickness: w.t, bare };
  });
}

/** The walls of `m` lying in a plane of normal `n`, the bare ones first. */
export function wallsAlong(m: Pick<FeJointMember, 'section' | 'axes'>, origin: Vec3, n: Vec3): WallPlane[] {
  return wallPlanes(m, origin).filter((w) => Math.abs(dot(w.normal, n)) > 0.98).sort((a, b) => Number(b.bare !== 0) - Number(a.bare !== 0));
}

/** How far the section of `m` reaches from its axis along the unit vector `v`, square to the axis. */
export function reach(m: Pick<FeJointMember, 'section' | 'axes'>, v: Vec3): number {
  let far = 0;
  for (const w of wallPlanes(m, [0, 0, 0])) {
    const half = scale(w.across, w.width / 2);
    for (const p of [add(w.middle, half), sub(w.middle, half)]) far = Math.max(far, dot(p, v) + (w.thickness / 2) * Math.abs(dot(w.normal, v)));
  }
  return far;
}

/** `axes` turned about their first by the angle that takes the unit vector `from` to `to`, both square to it. */
export function turned(axes: [Vec3, Vec3, Vec3], from: Vec3, to: Vec3): [Vec3, Vec3, Vec3] {
  const u = axes[0];
  const cos = Math.max(-1, Math.min(1, dot(from, to))), sin = dot(u, [from[1] * to[2] - from[2] * to[1], from[2] * to[0] - from[0] * to[2], from[0] * to[1] - from[1] * to[0]]);
  const rot = (v: Vec3): Vec3 => {
    const k = dot(u, v), c: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    return [0, 1, 2].map((i) => v[i]! * cos + c[i]! * sin + u[i]! * k * (1 - cos)) as Vec3;
  };
  return [u, unit(rot(axes[1])), unit(rot(axes[2]))];
}

/** The forces of a member given in `from` axes, in `to` axes that share the first. */
export function forcesIn(f: [number, number, number, number, number, number], from: [Vec3, Vec3, Vec3], to: [Vec3, Vec3, Vec3]): [number, number, number, number, number, number] {
  const turn = (y: number, z: number): [number, number] => {
    const g = add(scale(from[1], y), scale(from[2], z));
    return [dot(g, to[1]), dot(g, to[2])];
  };
  const [vy, vz] = turn(f[1], f[2]), [my, mz] = turn(f[4], f[5]);
  return [f[0], vy, vz, f[3], my, mz];
}
