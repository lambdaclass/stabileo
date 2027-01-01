import type { Materials } from '../types';
import type { BendRules } from '../shape';

export const GAMMA_MC = 1.5;
export const GAMMA_MS = 1.15;
export const ES = 2e5;
export const EPS_CU = 0.003;

/** 9.1.4, 9.3 and 9.4. The 90° hook of a stirrup is a rib's only (9.1.4a), so a cross tie is hooked at 135° at both ends. */
export const TS500_BENDS: BendRules = {
  mandrel: (dia, use) => ((use === 'longitudinal' ? 6 : 4) * dia) / 1000,
  extension: (dia, angle, use) => {
    const phi = dia / 1000;
    if (use === 'longitudinal') return 12 * phi;
    return angle === 90 ? Math.max(10 * phi, 0.07) : Math.max(6 * phi, 0.05);
  },
  crossTieHooks: [135, 135],
  clause: '9.3.1, 9.3.2',
};

export interface Ts500Mat {
  fck: number; fyk: number;
  fcd: number; fctk: number; fctd: number; fyd: number;
  k1: number; eyd: number; ec: number;
}

export const k1Of = (fck: number): number => Math.min(0.85, Math.max(0.7, 0.85 - 0.006 * (fck - 25)));

export function ts500Mat(m: Materials): Ts500Mat {
  const fck = m.fc, fyk = m.fy;
  const fctk = 0.35 * Math.sqrt(fck);
  const fyd = fyk / GAMMA_MS;
  return {
    fck, fyk, fcd: fck / GAMMA_MC, fctk, fctd: fctk / GAMMA_MC, fyd,
    k1: k1Of(fck), eyd: fyd / ES, ec: 3250 * Math.sqrt(fck) + 14000,
  };
}

export const rhoMinBeam = (t: Ts500Mat): number => 0.8 * t.fctd / t.fyd;

/** Axial force in kN, + compression; the bracket of 8.1.3 floored at zero for tension. */
export function axialFactor(nd: number, ac: number): number {
  const sigma = nd / (ac * 1000);
  return Math.max(0, nd >= 0 ? 1 + 0.07 * sigma : 1 + 0.3 * sigma);
}

/** Vcr of 8.1.3, kN: bw and d in m. */
export const vcrOf = (t: Ts500Mat, bw: number, d: number, nd = 0, ac = bw * d): number =>
  0.65 * t.fctd * bw * d * 1000 * axialFactor(nd, ac);

export const vmaxOf = (t: Ts500Mat, bw: number, d: number): number => 0.22 * t.fcd * bw * d * 1000;

/** Minimum shear reinforcement of 8.1.5, cm²/m over all legs. */
export const swMinOf = (t: Ts500Mat, bw: number): number => 0.3 * t.fctd / t.fyd * bw * 1e4;

/** The tail of a 180° hook, m: 6Ø, as Fig. 9.1 draws it over 9.3.1's 4Ø. */
export const hook180Tail = (dia: number): number => Math.max((6 * dia) / 1000, 0.06);

/** What lengthens a bar's anchorage (9.1.2a): `top`, cast in position I, in the upper half and within 300 mm of the free top face; `tight`, under 1.5Ø clear of its neighbour or a cover under Ø. */
export interface Bond { top?: boolean; tight?: boolean }

/** Straight anchorage of a ribbed bar in tension (9.1), m. */
export function lbOf(t: Ts500Mat, dia: number, bond: Bond = {}): number {
  const phi = dia / 1000;
  return Math.max(0.12 * (t.fyd / t.fctd) * phi, 20 * phi) * (dia > 32 ? 100 / (132 - dia) : 1) * (bond.top ? 1.4 : 1) * (bond.tight ? 1.2 : 1);
}

/** A bar ending in a standard hook (9.1.2b), m to the hook's outside. */
export const lbkOf = (t: Ts500Mat, dia: number, bond: Bond = {}): number => 0.75 * lbOf(t, dia, bond);

/** Whether bars `clear` m apart, their own cover `cover` m, need the 1.2 of 9.1.2a. */
export const tightBond = (dia: number, clear: number, cover: number): boolean => clear < (1.5 * dia) / 1000 - 1e-9 || cover < dia / 1000 - 1e-9;

/** A lap in tension of the `share` of the steel spliced at one section (9.2), m; `tie`, a member wholly in tension. */
export const lapOf = (t: Ts500Mat, dia: number, bond: Bond = {}, share = 1, tie = false): number => (tie ? 1.8 : 1 + 0.5 * share) * lbOf(t, dia, bond);

/** The lap of a column's bars at the foot of its storey, all of them there (9.2.6, 9.2.7), m. */
export const columnLapOf = (t: Ts500Mat, dia: number, tension: boolean): number => (tension ? 1.5 * lbOf(t, dia) : Math.max(lbOf(t, dia), 0.3));

/** 9.2.6: no lap of a bar thicker than this. */
export const LAP_MAX_DIA = 30;

export const minEccentricity = (h: number): number => 0.015 + 0.03 * h;
