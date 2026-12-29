import { AUTO_ORIENT_UP_REFERENCE, AUTO_ORIENT_VERTICAL_REFERENCE } from '../engine/local-axes-3d';
import type { Vec3 } from './exchange';

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const norm = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => scale(a, 1 / norm(a));
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** True when a member is vertical by the 0.999 cosine Stabileo, STAAD and SAF all orient by. */
export const isVertical = (ex: Vec3, up: Vec3) => Math.abs(dot(ex, up)) > 0.999;

/** Stabileo's local y and z of a member along `ex` before any roll. */
export function stabileoDefaultAxes(ex: Vec3): { ey: Vec3; ez: Vec3 } {
  const up = AUTO_ORIENT_UP_REFERENCE;
  const ref = isVertical(ex, up) ? AUTO_ORIENT_VERTICAL_REFERENCE : up;
  const ez = unit(sub(ref, scale(ex, dot(ref, ex))));
  return { ey: cross(ez, ex), ez };
}

/** Rotates y and z about x by `deg`, right hand, as `computeLocalAxes3D` applies a roll. */
export function rollAxes(ey: Vec3, ez: Vec3, deg: number): { ey: Vec3; ez: Vec3 } {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return {
    ey: [c * ey[0] + s * ez[0], c * ey[1] + s * ez[1], c * ey[2] + s * ez[2]],
    ez: [-s * ey[0] + c * ez[0], -s * ey[1] + c * ez[1], -s * ey[2] + c * ez[2]],
  };
}

/** Degrees in (−180, 180], with the float noise of the trigonometry taken off. */
export function tidyAngle(deg: number): number {
  let a = ((deg % 360) + 360) % 360;
  if (a > 180) a -= 360;
  const r = Math.round(a * 1e6) / 1e6;
  return Object.is(r, -0) || Math.abs(r) < 1e-9 ? 0 : r === -180 ? 180 : r;
}

/** The roll that turns Stabileo's default local y of a member along `ex` onto `ey`. */
export function rollFor(ex: Vec3, ey: Vec3): number {
  const d = stabileoDefaultAxes(ex);
  return tidyAngle((Math.atan2(dot(ey, d.ez), dot(ey, d.ey)) * 180) / Math.PI);
}

/** Stabileo's local axes of a member along `ex` with `roll`. */
export function stabileoAxes(ex: Vec3, roll = 0): { ey: Vec3; ez: Vec3 } {
  const d = stabileoDefaultAxes(ex);
  return roll ? rollAxes(d.ey, d.ez, roll) : d;
}
