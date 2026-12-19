import { barArea } from '../bars';
import type { BeamContext } from '../beam-row';
import type { Stirrups, TorsionMode } from '../types';
import { axialFactor, tauC, tauCMax, type Is456Mat } from './basis';

const KN = 1000;

/** The stirrups' fy, never above 415 MPa (40.4, 26.5.1.6). */
export const stirrupFy = (t: Is456Mat): number => Math.min(t.fy, 415);

export interface ShearState {
  d: number; vu: number; nu: number; tu: number;
  /** Ve = Vu + 1.6·Tu/b (41.3.1), kN; Vu where no torsion is designed. */
  ve: number;
  /** MPa: τv (on Ve), τc (Table 19 × δ of 40.2.2) and τc,max (Table 20). */
  tauV: number; tauC: number; tauCMax: number; delta: number; pt: number;
  /** kN: τc·b·d and τc,max·b·d. */
  vc: number; vmax: number;
  /** cm²/m over all legs: what the shear asks past the concrete, and the least of 26.5.1.6. */
  swReq: number; swMin: number;
  sMax: number;
}

/** 40.1–40.4 with the axial force `nu` (kN, + compression) and 100·As/(b·d) = `pt` of the tension steel at the section. */
export function shearState(t: Is456Mat, b: number, h: number, d: number, vu: number, nu: number, pt: number, tu = 0): ShearState {
  const fys = stirrupFy(t) / 1.15;
  const ve = vu + 1.6 * tu / b;
  const delta = axialFactor(nu, b * h, t.fck);
  const tc = tauC(t.fck, pt) * delta, tmax = tauCMax(t.fck);
  const vc = tc * b * d * KN, vmax = tmax * b * d * KN;
  const swMin = 0.4 * b / (stirrupFy(t) * 0.87) * 1e4;
  const swReq = ve > vc ? (ve - vc) / (fys * KN * d) * 1e4 : 0;
  return { d, vu, nu, tu, ve, tauV: ve / (b * d * KN), tauC: tc, tauCMax: tmax, delta, pt, vc, vmax, swReq, swMin, sMax: Math.min(0.75 * d, 0.3) };
}

export const vrOf = (t: Is456Mat, s: ShearState, st: Stirrups): number =>
  Math.min(s.vc + (st.spacing > 0 ? st.legs * barArea(st.dia) * 1e-4 / st.spacing : 0) * stirrupFy(t) / 1.15 * KN * s.d, s.vmax);

export interface TorsionState {
  td: number; tdDesign: number; design: boolean; compatibility: boolean;
  /** Centre-to-centre of the corner bars, m. */
  b1: number; d1: number;
  /** cm²/m of the closed hoop's two legs together (41.4.3), its least, and m of spacing (26.5.1.7). */
  asv: number; asvMin: number; sMax: number;
  mt: number;
}

/** 41: torsion designed where equilibrium needs it; where it is of compatibility no design is asked (41.1). */
export function torsionState(t: Is456Mat, c: BeamContext, b: number, h: number, sh: ShearState, td: number, mode: TorsionMode, sd = c.stirrupDia, longDia = 16): TorsionState {
  const compatibility = mode === 'compatibility';
  const tdDesign = compatibility ? 0 : Math.abs(td);
  const fys = stirrupFy(t) / 1.15;
  const inset = c.cover + sd / 1000 + longDia / 2000;
  const b1 = Math.max(1e-3, b - 2 * inset), d1 = Math.max(1e-3, h - 2 * inset);
  const design = tdDesign > 1e-6 && sh.tauV > sh.tauC + 1e-12;
  const asv = design ? (tdDesign / (b1 * d1 * fys * KN) + sh.vu / (2.5 * d1 * fys * KN)) * 1e4 : 0;
  const asvMin = design ? (sh.tauV - sh.tauC) * b / fys * 1e4 : 0;
  const x1 = Math.min(b, h) - 2 * c.cover, y1 = Math.max(b, h) - 2 * c.cover;
  return { td: Math.abs(td), tdDesign, design, compatibility, b1, d1, asv, asvMin, sMax: tdDesign > 1e-6 ? Math.min(x1, (x1 + y1) / 4, 0.3) : Infinity, mt: design ? tdDesign * (1 + h / b) / 1.7 : 0 };
}
