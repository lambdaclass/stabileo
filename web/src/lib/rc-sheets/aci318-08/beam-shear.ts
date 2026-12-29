import { barArea } from '../bars';
import type { BeamContext } from '../beam-row';
import type { Stirrups, TorsionMode } from '../types';
import { fytOf, reducedOf, rootFc, type Aci08Mat } from './basis';

const KN = 1000;

export interface ShearState {
  d: number; vu: number; nu: number;
  /** kN: Vc and the most the stirrups may take, 0.66·√f'c·bw·d (11.4.7.9), both nominal. */
  vc: number; vsMax: number;
  /** cm²/m over all legs. */
  avReq: number; avMin: number;
  sMax: number;
  /** Vs past 0.33·√f'c·bw·d, where the spacing halves. */
  close: boolean;
  /** φ·(Vc + Vs,max), kN. */
  ceiling: number;
}

/** NTC 5.5.3.1.1 with the least stirrups and, where `rho` says there are none, 5.5.3.2.1 with the size effect, MPa; between 0.08 and 0.42·√f'c, the lower one lost under tension. */
function ntcShearStress(t: Aci08Mat, d: number, stress: number, rho?: number): number {
  const root = rootFc(t.fc), size = Math.min(1, Math.sqrt(2 / (1 + 0.004 * d * 1000)));
  const v = (rho === undefined ? 0.17 : 0.66 * size * Math.cbrt(Math.max(0, rho))) * root + Math.min(stress / 6, 0.05 * t.fc);
  return Math.min(0.42 * root, Math.max(stress < 0 ? 0 : 0.08 * root, v));
}

/** 11.2.1.1, 11.2.1.2 in compression and 11.2.2.3 in tension, kN; `pu` + in compression, `rho` the tension steel of a web without the least stirrups. */
export function vcOf(t: Aci08Mat, bw: number, d: number, pu = 0, ag = bw * d, rho?: number): number {
  const stress = pu / ag / KN;
  if (t.set.ntc) return ntcShearStress(t, d, stress, rho) * reducedOf(t, bw) * d * KN;
  const k = stress >= 0 ? 1 + stress / 14 : Math.max(0, 1 + 0.29 * stress);
  return 0.17 * k * rootFc(t.fc) * bw * d * KN;
}

/** 11.4.6.3, cm²/m. */
export const avMinOf = (t: Aci08Mat, bw: number): number => Math.max(0.062 * Math.sqrt(t.fc), 0.35) * bw / fytOf(t) * 1e4;

export function shearState(t: Aci08Mat, b: number, d: number, vu: number, pu: number, ag = b * d): ShearState {
  const vc = vcOf(t, b, d, pu, ag), root = rootFc(t.fc) * reducedOf(t, b) * d * KN;
  const vs = Math.max(0, vu / t.set.phiShear - vc);
  const close = vs > 0.33 * root;
  return {
    d, vu, nu: pu, vc, vsMax: 0.66 * root,
    avReq: vs / (fytOf(t) * KN * d) * 1e4, avMin: avMinOf(t, b), close,
    sMax: close ? Math.min(d / 4, 0.3) : Math.min(d / 2, 0.6),
    ceiling: t.set.phiShear * (vc + 0.66 * root),
  };
}

export const phiVnOf = (t: Aci08Mat, s: ShearState, st: Stirrups): number => {
  const vs = st.spacing > 0 ? st.legs * barArea(st.dia) * 1e-4 / st.spacing * fytOf(t) * KN * s.d : 0;
  return t.set.phiShear * (s.vc + Math.min(vs, s.vsMax));
};

export interface TorsionState {
  tu: number; tuDesign: number; design: boolean;
  /** 11.5.1 and 11.5.2.2, kN·m. */
  threshold: number; cracking: number;
  aoh: number; ph: number;
  /** cm²/m of one leg; cm² of longitudinal steel and its least. */
  atS: number; al: number; alMin: number;
  /** The two sides of 11.5.3.1, MPa. */
  stress: number; stressMax: number;
  sMax: number; sectionOk: boolean;
}

export function torsionState(t: Aci08Mat, c: Pick<BeamContext, 'cover' | 'stirrupDia'>, width: number, h: number, sh: ShearState, tq: number, mode: TorsionMode, sd = c.stirrupDia): TorsionState {
  const b = reducedOf(t, width), tu = Math.abs(tq), acp = b * h, pcp = 2 * (b + h), root = rootFc(t.fc);
  const axial = Math.sqrt(Math.max(0, 1 + sh.nu / (0.33 * acp * root * KN)));
  const threshold = t.set.phiShear * 0.083 * root * acp * acp / pcp * axial * KN, cracking = t.set.phiShear * 0.33 * root * acp * acp / pcp * axial * KN;
  const design = tu > threshold + 1e-9;
  const tuDesign = !design ? 0 : mode === 'compatibility' ? Math.min(tu, cracking) : tu;
  const x1 = Math.max(0.02, b - 2 * c.cover - sd / 1000), y1 = Math.max(0.02, h - 2 * c.cover - sd / 1000);
  const aoh = x1 * y1, ph = 2 * (x1 + y1), fyt = fytOf(t);
  const atS = tuDesign / (t.set.phiShear * 2 * 0.85 * aoh * fyt * KN) * 1e4;
  const alMin = design ? Math.max(0, 0.42 * Math.sqrt(t.fc) * acp / t.fy * 1e4 - Math.max(atS, 0.175 * b / fyt * 1e4) * ph * fyt / t.fy) : 0;
  const al = design ? Math.max(atS * ph * fyt / t.fy, alMin) : 0;
  const v = sh.vu / (b * sh.d * KN), tau = tuDesign * ph / (1.7 * aoh * aoh * KN);
  const stress = Math.hypot(v, tau), stressMax = t.set.phiShear * (sh.vc / (b * sh.d * KN) + 0.66 * root);
  return { tu, tuDesign, design, threshold, cracking, aoh, ph, atS, al, alMin, stress, stressMax, sMax: design ? Math.min(ph / 8, 0.3) : Infinity, sectionOk: !design || stress <= stressMax + 1e-9 };
}

/** The longitudinal bars torsion asks: at most 300 mm apart round the hoop, one at each corner (11.5.6.2). */
export const torsionBars = (ph: number): number => Math.max(4, 2 * Math.ceil(ph / 0.3 / 2 - 1e-9));
/** 11.5.6.2: at least 0.042 times the stirrup spacing and 10 mm. */
export const torsionBarDia = (spacing: number): number => Math.max(10, 42 * spacing);
