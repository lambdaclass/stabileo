import { barArea } from '../bars';
import type { BeamContext, BeamDemand } from '../beam-row';
import type { Stirrups, TorsionMode } from '../types';
import { swMinOf, vcrOf, vmaxOf, type Ts500Mat } from './basis';

export interface ShearState {
  d: number; vd: number; nd: number;
  vcr: number; vc: number; vmax: number;
  /** cm²/m over all legs. */
  swReq: number; swMin: number;
  sMax: number; dense: boolean;
}

export function shearState(t: Ts500Mat, b: number, h: number, d: number, vd: number, nd: number): ShearState {
  const vcr = vcrOf(t, b, d, nd, b * h);
  const vc = 0.8 * vcr;
  const swReq = vd > vcr ? (vd - vc) / (t.fyd * 1000 * d) * 1e4 : 0;
  const dense = vd > 3 * vcr;
  return { d, vd, nd, vcr, vc, vmax: vmaxOf(t, b, d), swReq, swMin: swMinOf(t, b), sMax: d / (dense ? 4 : 2), dense };
}

export const vrOf = (t: Ts500Mat, s: ShearState, st: Stirrups): number =>
  Math.min(s.vc + (st.spacing > 0 ? st.legs * barArea(st.dia) * 1e-4 / st.spacing : 0) * t.fyd * 1000 * s.d, s.vmax);

/** The bars that hold the torsion: the stirrup and the corner bars, mm, whose centres bound Ae. */
export interface TorsionCage { stirrup: number; corner: number }

export interface TorsionState {
  /** S of Table 8.2, m³, with what the slab adds of it. */
  s: number; tcr: number; td: number; tdDesign: number;
  interaction: number;
  /** Past 0.65·fctd·S the torsion takes closed stirrups and bars, 8.2.5a's at least; `cracked`, past (8.10) and in equilibrium, 8.2.4's. */
  design: boolean; cracked: boolean;
  ae: number; ue: number;
  /** (8.14) over all legs, cm²/m; without cracking, the shear's own. */
  aov: number;
  /** One leg of the closed stirrup, cm²/m: (8.15) and the torsion's part of (8.17). */
  aot: number; aoMin: number;
  /** Longitudinal steel, cm². */
  asl: number;
  vt: number; vtMax: number; sectionOk: boolean;
  sMax: number;
}

const FLANGE_REACH = 3;

/** Table 8.2, a T or L section with its flange out to three times its thickness each side. */
export function torsionModulus(b: number, h: number, flange?: BeamDemand['flange']): number {
  const x = Math.min(b, h), y = Math.max(b, h), web = (x * x * y) / 3;
  if (!flange || flange.bf <= b) return web;
  const sides = flange.kind === 'L' ? 1 : 2, over = Math.min((flange.bf - b) / sides, FLANGE_REACH * flange.hf);
  const [p, q] = [Math.min(over, flange.hf), Math.max(over, flange.hf)];
  return web + (sides * p * p * q) / 3;
}

export function torsionState(t: Ts500Mat, c: BeamContext, b: number, h: number, sh: ShearState, td: number, mode: TorsionMode, cage: TorsionCage = { stirrup: c.stirrupDia, corner: 12 }, flange?: BeamDemand['flange']): TorsionState {
  const s = torsionModulus(b, h, flange), tcr = 1.35 * t.fctd * s * 1000;
  const share = (demand: number, capacity: number) => (Math.abs(demand) <= 1e-9 ? 0 : capacity > 0 ? (demand / capacity) ** 2 : Infinity);
  const interaction = share(sh.vd, sh.vcr) + share(td, tcr);
  const design = td > 0.65 * t.fctd * s * 1000 + 1e-9, cracked = design && mode === 'equilibrium' && interaction > 1 + 1e-9;
  const tdDesign = design && mode === 'compatibility' ? tcr : td;
  const inset = 2 * c.cover + (2 * cage.stirrup + cage.corner) / 1000;
  const bk = Math.max(1e-3, b - inset), hk = Math.max(1e-3, h - inset), ae = bk * hk, ue = 2 * (bk + hk);
  const per = (tdDesign / (2 * ae * t.fyd * 1000)) * 1e4;
  const vt = sh.vd + (tdDesign / s) * b * sh.d;
  return {
    s, tcr, td, tdDesign, interaction, design, cracked, ae, ue,
    aov: cracked ? (Math.max(0, sh.vd - sh.vc) / (t.fyd * 1000 * sh.d)) * 1e4 : sh.swReq,
    aot: cracked ? per : 0,
    aoMin: design ? 0.15 * (t.fctd / t.fyd) * 1.3 * Math.min(1, sh.vd > 1e-9 ? tdDesign / (sh.vd * b) : 1) * b * 1e4 : 0,
    asl: design ? per * ue : 0,
    vt, vtMax: sh.vmax, sectionOk: !design || vt <= sh.vmax + 1e-6, sMax: design ? Math.min(sh.d / 2, ue / 8, 0.3) : Infinity,
  };
}

/** What one leg of the stirrups needs, cm²/m: (8.13), and no less than (8.17), whose first term is (8.6) over the legs. */
export const legNeed = (sh: ShearState, tor: TorsionState, legs: number): number => Math.max(tor.aov / legs + tor.aot, sh.swMin / legs + tor.aoMin);
