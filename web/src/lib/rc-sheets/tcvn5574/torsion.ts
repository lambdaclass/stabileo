import { barArea } from '../bars';
import type { Stirrups } from '../types';
import type { TcvnMat } from './basis';
import { capacityOf } from './shear';

/** Torsion under a quarter of the cracking moment Rbt·b²·(3h − b)/6 is left out, the sheets' criterion (ACI 318-19 §22.7.4 takes the same share). */
export const NEGLECTED = 0.25;

export const crackingTorque = (t: TcvnMat, b: number, h: number): number => {
  const x = Math.min(b, h), y = Math.max(b, h);
  return t.rbt * 1000 * x * x * (3 * y - x) / 6;
};

/** T0 of the strip between spatial sections (8.1.4.2), kN·m. */
export const stripTorque = (t: TcvnMat, b: number, h: number): number => 0.1 * t.rb * 1000 * Math.min(b, h) ** 2 * Math.max(b, h);

/**
 * Tsw,1 + Ts,1 of one face (8.1.4.2), kN·m: q1 the force of one stirrup leg (kN/m), as1 the bars at
 * the face (m²), z1 its side and z2 the other. The bars and the stirrups count only as far as
 * q1·Z1/(Rs·As,1) stays within 0.5 … 1.5.
 */
export function faceTorque(t: TcvnMat, q1: number, as1: number, z1: number, z2: number): number {
  const transverse = q1 * z1, longitudinal = t.rs * 1000 * as1;
  const tr = Math.min(transverse, 1.5 * longitudinal), lo = Math.min(longitudinal, 2 * transverse);
  return z2 * (tr * z1 / (2 * z2 + z1) + 0.5 * lo);
}

/** Longitudinal bars at each face, m². */
export interface FaceSteel { bottom: number; top: number; side: number }

export interface TorsionCheck {
  /** T/T0 + Q/Q0 on the strip (8.1.4.4) and on the spatial sections with their stirrups. */
  strip: number; shear: number;
  /** (T/T0)² + (M/M0)² at the face the moment stretches (8.1.4.3). */
  moment: number;
  t0: number; ratio: number;
}

export interface TorsionInput {
  b: number; h: number; d: number;
  td: number; vd: number; phiN: number;
  /** M/Mult of the section, sagging and hogging. */
  mPos: number; mNeg: number;
  faces: FaceSteel; stirrups: Stirrups;
}

export function torsionCheck(t: TcvnMat, i: TorsionInput): TorsionCheck {
  const { b, h, d, stirrups: st } = i;
  const q1 = st.spacing > 0 ? barArea(st.dia) * 1e-4 / st.spacing * t.rsw * 1000 : 0;
  const bottom = faceTorque(t, q1, i.faces.bottom, b, h), top = faceTorque(t, q1, i.faces.top, b, h), side = faceTorque(t, q1, i.faces.side, h, b);
  const share = (x: number, cap: number) => (x <= 1e-9 ? 0 : cap > 1e-12 ? x / cap : Infinity);
  const t0 = Math.min(bottom, top, side);
  const strip = share(i.td, stripTorque(t, b, h)) + share(i.vd, 0.3 * t.rb * 1000 * b * d * i.phiN);
  const shear = share(i.td, t0) + share(i.vd, capacityOf(t, b, d, st.legs * q1, i.phiN));
  const with2 = (m: number, cap: number) => share(i.td, cap) ** 2 + m ** 2;
  const moment = Math.max(with2(i.mPos, bottom), with2(i.mNeg, top));
  return { strip, shear, moment, t0, ratio: Math.max(strip, shear, Math.sqrt(moment)) };
}

/** The bars round the web as the faces share them: one at each corner, the rest up the sides, m². */
export function faceShare(count: number, dia: number): { flat: number; side: number } {
  const a = barArea(dia) * 1e-4;
  return count < 4 ? { flat: 0, side: 0 } : { flat: 2 * a, side: (2 + Math.floor((count - 4) / 2)) * a };
}
