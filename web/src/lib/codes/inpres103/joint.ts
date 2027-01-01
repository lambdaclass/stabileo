import { OVERSTRENGTH_103, type Edition103 } from './basis';
import type { Frame103 } from './column';

/** bj, m: `bc` the column across the beam, `hc` along it, `bw` the beam and `e` how far its axis stands off the column's. */
export function jointWidth(bc: number, hc: number, bw: number, e = 0): number {
  const own = bc > bw ? Math.min(bc, bw + 0.5 * hc) : Math.min(bw, bc + 0.5 * hc);
  return Math.max(0, e > 0 ? Math.min(own, 0.5 * (bw + bc + 0.5 * hc) - e) : own);
}

/** Vjh, kN, where the beams hinge: `as` cm² that yield in tension on one face and in compression on the other, `vcol` what the columns take off. */
export const jointShear103 = (fy: number, as: number, vcol: number): number => Math.max(0, OVERSTRENGTH_103 * fy * as * 0.1 - vcol);

/** Vcol, kN: the beams' overstrength moments at the column's axis over half the storeys above and under. */
export const columnShearAt = (moments: number, above: number, below: number): number => (above + below > 0 ? (2 * moments) / (above + below) : 0);

/** Vjh where the columns hinge. */
export const hingedJointShear = (above: number, below: number, hb: number, vu: number): number => Math.max(0, (Math.abs(above) + Math.abs(below)) / hb - vu);

/** The most Vjh over bj·hc, MPa: by the frame in 2021 and by the concrete in 2005. */
export function jointStressMost(e: Edition103, fc: number, frame: Frame103): number {
  if (e === '2021') return (frame === 'plane' ? 0.25 : 0.2) * Math.min(fc, 50);
  return fc <= 30 ? 0.16 * fc : Math.min(6, 0.13 * fc);
}

/** Of the steel of the column's most loaded face, what its joint keeps between the corners. */
export const JOINT_VERTICAL = 0.4;
