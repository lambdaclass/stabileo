import { barArea } from '../bars';
import type { BeamContext } from '../beam-row';
import type { Stirrups, TorsionMode } from '../types';
import { alphaV2, fywdOf, swMinOf, vc0Of, vrd2Of, type NbrMat } from './basis';

export interface ShearState {
  d: number; vd: number; nd: number;
  /** kN: Vc of model I and VRd2. */
  vc: number; vrd2: number;
  /** cm²/m over all legs. */
  swReq: number; swMin: number;
  /** Stirrup spacing and the spacing of their legs across the web (18.3.3.2), m. */
  sMax: number; stMax: number;
}

/** 17.4.2.2, model I (θ = 45°, stirrups at 90°): VRd3 = Vc + (Asw/s)·0.9·d·fywd ≤ VRd2. */
export function shearState(t: NbrMat, b: number, d: number, vd: number, nd: number): ShearState {
  const vc = vc0Of(t, b, d, nd), vrd2 = vrd2Of(t, b, d);
  const swReq = vd > vc ? (vd - vc) / (0.9 * d * fywdOf(t) * 1000) * 1e4 : 0;
  const light = vd <= 0.67 * vrd2;
  return {
    d, vd, nd, vc, vrd2, swReq, swMin: swMinOf(t, b),
    sMax: light ? Math.min(0.6 * d, 0.3) : Math.min(0.3 * d, 0.2),
    stMax: vd <= 0.2 * vrd2 ? Math.min(d, 0.8) : Math.min(0.6 * d, 0.35),
  };
}

export const vrOf = (t: NbrMat, s: ShearState, st: Stirrups): number =>
  Math.min(s.vc + (st.spacing > 0 ? st.legs * barArea(st.dia) * 1e-4 / st.spacing : 0) * 0.9 * s.d * fywdOf(t) * 1000, s.vrd2);

export interface TorsionState {
  td: number; tdDesign: number; design: boolean;
  /** The equivalent hollow section of 17.5.1.4.1: wall he, area Ae and perimeter ue of its centre line, m. */
  he: number; ae: number; ue: number;
  /** TRd2 = 0.5·αv2·fcd·Ae·he (θ = 45°), kN·m. */
  trd2: number;
  /** VSd/VRd2 + TSd/TRd2 (17.7.2.2). */
  interaction: number;
  /** cm²/m of one leg, cm² of longitudinal steel, and its least by 17.5.1.2. */
  aoS: number; asl: number; aslMin: number;
  /** The torsion that works all of `asl`, kN·m. */
  tdFull: number;
  sectionOk: boolean;
}

export function torsionState(t: NbrMat, c: BeamContext, b: number, h: number, sh: ShearState, td: number, mode: TorsionMode, sd = c.stirrupDia, longDia = 16): TorsionState {
  const tdDesign = mode === 'compatibility' ? 0 : Math.abs(td);
  const c1 = c.cover + sd / 1000 + longDia / 2000;
  const area = b * h, u = 2 * (b + h);
  const he = area / u >= 2 * c1 ? Math.max(2 * c1, Math.min(area / u, b - 2 * c1)) : Math.min(area / u, b - 2 * c1);
  const thin = area / u < 2 * c1;
  const ae = Math.max(1e-6, thin ? (b - 2 * c1) * (h - 2 * c1) : (b - he) * (h - he)), ue = thin ? 2 * (b - 2 * c1 + h - 2 * c1) : 2 * (b - he + h - he);
  const fywd = fywdOf(t);
  const trd2 = 0.5 * alphaV2(t) * t.fcd * ae * he * 1000;
  const design = tdDesign > 1e-6;
  const interaction = sh.vd / sh.vrd2 + tdDesign / trd2;
  const aoS = design ? tdDesign / (2 * ae * fywd * 1000) * 1e4 : 0;
  const aslMin = design ? 0.2 * t.fctm / Math.min(t.fyk, 500) * he * ue * 1e4 : 0;
  const twisted = tdDesign * ue / (2 * ae * fywd * 1000) * 1e4, asl = design ? Math.max(twisted, aslMin) : 0;
  return { td: Math.abs(td), tdDesign, design, he, ae, ue, trd2, interaction, aoS, asl, aslMin, tdFull: design ? tdDesign * asl / twisted : 0, sectionOk: !design || interaction <= 1 + 1e-9 };
}
