import { cross, dot, isVertical, rollAxes, rollFor, scale, stabileoAxes, tidyAngle, unit } from '../axes';
import type { Vec3 } from '../exchange';

/**
 * STAAD's global axes as Stabileo's. With Y up (the default), Stabileo x = STAAD X,
 * y = −STAAD Z and z = STAAD Y; with SET Z UP they are the same axes.
 */
const neg = (v: number) => 0 - v + 0;
export const toStabileo = (v: Vec3, zUp: boolean): Vec3 => (zUp ? [v[0] + 0, v[1] + 0, v[2] + 0] : [v[0] + 0, neg(v[2]), v[1] + 0]);
export const fromStabileo = (v: Vec3, zUp: boolean): Vec3 => (zUp ? [v[0] + 0, v[1] + 0, v[2] + 0] : [v[0] + 0, v[2] + 0, neg(v[1])]);

/**
 * A member's local y and z in STAAD's global axes for BETA 0 (Technical Reference, "Relationship
 * between global and local coordinates"). Y up: a vertical member has local z along +Z, any other
 * keeps local z horizontal. Z up: a vertical member has local y along +Y, any other keeps local y
 * horizontal and local z up.
 */
export function staadDefaultAxes(x: Vec3, zUp: boolean): { y: Vec3; z: Vec3 } {
  if (!zUp) {
    if (isVertical(x, [0, 1, 0])) {
      const z: Vec3 = [0, 0, 1];
      return { y: cross(z, x), z };
    }
    const z = unit(cross(x, [0, 1, 0]));
    return { y: cross(z, x), z };
  }
  if (isVertical(x, [0, 0, 1])) {
    const y: Vec3 = [0, 1, 0];
    return { y, z: cross(x, y) };
  }
  const y = unit(cross([0, 0, 1], x));
  return { y, z: cross(x, y) };
}

/**
 * The Stabileo roll that gives a member the axes STAAD gives it with `beta`. STAAD's local y is
 * Stabileo's local z and STAAD's local z is Stabileo's −y, which keeps STAAD's IZ the strong-axis
 * inertia of an upright beam, as Stabileo's iy is.
 */
export function rollFromBeta(xStaad: Vec3, beta: number, zUp: boolean): number {
  const d = staadDefaultAxes(xStaad, zUp);
  const r = rollAxes(d.y, d.z, beta);
  return rollFor(toStabileo(xStaad, zUp), scale(toStabileo(r.ez, zUp), -1));
}

/** The BETA that gives a STAAD member the axes a Stabileo roll gives it: the inverse of `rollFromBeta`. */
export function betaFromRoll(exStabileo: Vec3, roll: number, zUp: boolean): number {
  const { ey } = stabileoAxes(exStabileo, roll);
  const target = fromStabileo(scale(ey, -1), zUp);
  const d = staadDefaultAxes(fromStabileo(exStabileo, zUp), zUp);
  return tidyAngle((Math.atan2(-dot(target, d.y), dot(target, d.z)) * 180) / Math.PI);
}
