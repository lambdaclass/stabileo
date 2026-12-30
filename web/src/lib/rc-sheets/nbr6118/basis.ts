import type { Materials } from '../types';
import type { ConcreteLaw } from '../parabola-rect';
import type { BendRules } from '../shape';
import { ACI_BENDS } from '../bars';

export const GAMMA_C = 1.4;
export const GAMMA_S = 1.15;
export const ES = 2.1e5;
/** The key of a rule the sheets take from NBR 6118:2014 because the 2023 text read here does not carry it. */
export const toConfirm = (label: string): string => `rcSheets.nbr6118.u.${label.split('.').slice(2).join('.')}`;

/** Tabela 9.1: mandrels of 5·Ø under 20 mm and 8·Ø from 20 mm (CA-50), 4·Ø and 5·Ø for CA-25; 90° hooks with 8·Ø straight past the bend (9.4.2.3). Stirrups keep ACI's. */
export const NBR_BENDS: BendRules = {
  ...ACI_BENDS,
  mandrel: (dia, use) => (use === 'transverse' ? ACI_BENDS.mandrel(dia, use) : (dia < 20 ? 5 : 8) * dia / 1000),
  extension: (dia, angle, use) => (use === 'transverse' ? ACI_BENDS.extension(dia, angle, use) : 8 * dia / 1000),
  clause: 'Tabela 9.1, 9.4.2.3',
};

/** What the section mechanics read of a material: the block σ over λ·x of `section.ts`, the law of `biaxial.ts` it stands for where the width of the compressed zone is constant, and the pivots of εcu and εc2. */
export interface SectionMat {
  law: ConcreteLaw;
  sigmaC: number; lambda: number; ec2: number; ecu: number;
  /** The steel in tension and in compression, MPa. */
  fyd: number; fydc: number; es: number;
  /** x/d a tension section may reach. */
  xdMax: number;
}

export interface NbrMat extends SectionMat {
  fck: number; fyk: number;
  fcd: number; fyd: number;
  /** fct,m, fctk,inf = 0.7·fct,m, fctk,sup = 1.3·fct,m and fctd = fctk,inf/γc (8.2.5), MPa. */
  fctm: number; fctkInf: number; fctkSup: number; fctd: number;
  /** The block's stress 0.85·ηc·fcd·(αc of 17.2.2 past C50) and depth λ·x. */
  sigmaC: number; lambda: number;
  /** εc2 and εcu of 8.2.10.1: 2 ‰ and 3.5 ‰ up to C50, then 2 ‰ + 0.085 ‰·(fck − 50)^0.53 and 2.6 ‰ + 35 ‰·((90 − fck)/100)^4. */
  ec2: number; ecu: number; eyd: number;
  /** Ecs = αi·Eci, granite (αE = 1), MPa (8.2.8). */
  ecs: number;
  /** x/d at which the ductility of 14.6.4.3 ends. */
  xdMax: number;
}

/** ηc of 8.2.10.1 (2023): 1 up to C40, (40/fck)^(1/3) past it. */
export const etaC = (fck: number): number => (fck <= 40 ? 1 : (40 / fck) ** (1 / 3));

export function nbrMat(m: Materials): NbrMat {
  const fck = m.fc, fyk = m.fy;
  const fctm = fck <= 50 ? 0.3 * fck ** (2 / 3) : 2.12 * Math.log(1 + 0.11 * fck);
  const fctkInf = 0.7 * fctm;
  const fcd = fck / GAMMA_C, fyd = fyk / GAMMA_S;
  const lambda = fck <= 50 ? 0.8 : 0.8 - (fck - 50) / 400;
  const alphaC = fck <= 50 ? 0.85 : 0.85 * (1 - (fck - 50) / 200);
  const ecu = fck <= 50 ? 0.0035 : (2.6 + 35 * ((90 - fck) / 100) ** 4) / 1000;
  const ec2 = fck <= 50 ? 0.002 : (2 + 0.085 * (fck - 50) ** 0.53) / 1000;
  const eci = fck <= 50 ? 5600 * Math.sqrt(fck) : 21500 * (fck / 10 + 1.25) ** (1 / 3);
  return {
    fck, fyk, fcd, fyd, fctm, fctkInf, fctkSup: 1.3 * fctm, fctd: fctkInf / GAMMA_C,
    sigmaC: alphaC * etaC(fck) * fcd, lambda, ec2, ecu, law: { peak: 0.85 * etaC(fck) * fcd, ec2, n: fck <= 50 ? 2 : 1.4 + 23.4 * ((90 - fck) / 100) ** 4 }, fydc: fyd, es: ES, eyd: fyd / ES,
    ecs: Math.min(1, 0.8 + 0.2 * fck / 80) * eci, xdMax: fck <= 50 ? 0.45 : 0.35,
  };
}

/** 17.3.5.2.1: the steel for Md,min = 0.8·W0·fctk,sup, never under 0.15 % of the section; the flexure module turns it into an area. */
export const md0Of = (t: NbrMat, b: number, h: number): number => 0.8 * (b * h * h / 6) * t.fctkSup * 1000;

/** αv2 = 1 − fck/250 (17.4.2.2). */
export const alphaV2 = (t: NbrMat): number => 1 - t.fck / 250;

/** Vc0 = 0.6·fctd·bw·d, kN (17.4.2.2, model I); none where the section is in tension. */
export const vc0Of = (t: NbrMat, bw: number, d: number, nd = 0): number => (nd < -1e-9 ? 0 : 0.6 * t.fctd * bw * d * 1000);

/** VRd2 = 0.27·αv2·fcd·bw·d, kN. */
export const vrd2Of = (t: NbrMat, bw: number, d: number): number => 0.27 * alphaV2(t) * t.fcd * bw * d * 1000;

/** ρsw,min = 0.2·fct,m/fywk (17.4.1.1.1), cm²/m over all legs. */
export const swMinOf = (t: NbrMat, bw: number): number => 0.2 * t.fctm / Math.min(t.fyk, 500) * bw * 1e4;

/** fywd ≤ 435 MPa (17.4.2.2). */
export const fywdOf = (t: NbrMat): number => Math.min(t.fyd, 435);

/** fbd = η1·η2·η3·fctd, η1 = 2.25 for ribbed bars (CA-50), 1.0 otherwise (Tabela 8.2), η2 = 0.7 in poor bond (9.3.1), η3 for Ø ≥ 32 mm. */
export function fbdOf(t: NbrMat, dia: number, good = true): number {
  const eta1 = t.fyk >= 400 && t.fyk < 550 ? 2.25 : 1;
  const eta3 = dia < 32 ? 1 : (132 - dia) / 100;
  return eta1 * (good ? 1 : 0.7) * eta3 * t.fctd;
}

/** lb = (Ø/4)·(fyd/fbd) ≥ 25·Ø (9.4.2.4), m. */
export const lbOf = (t: NbrMat, dia: number, good = true): number => Math.max((dia / 4000) * t.fyd / fbdOf(t, dia, good), 25 * dia / 1000);

/** α0t of 9.5.2.2.1 (2014) by the share spliced at one section. */
export function alpha0t(share: number): number {
  if (share <= 0.2 + 1e-9) return 1.2;
  if (share <= 0.25 + 1e-9) return 1.4;
  if (share <= 1 / 3 + 1e-9) return 1.6;
  if (share <= 0.5 + 1e-9) return 1.8;
  return 2;
}

/** The laps of 9.5.2.2 and 9.5.2.3 (2014): in tension α0t·lb ≥ max(0.3·α0t·lb; 15·Ø; 200 mm); in compression lb ≥ max(0.6·lb; 15·Ø; 200 mm). */
export function lapOf(t: NbrMat, dia: number, tension: boolean, good = true, share = 1): number {
  const lb = lbOf(t, dia, good), phi = dia / 1000;
  if (!tension) return Math.max(lb, 0.6 * lb, 15 * phi, 0.2);
  const a = alpha0t(share);
  return Math.max(a * lb, 0.3 * a * lb, 15 * phi, 0.2);
}

/** 9.3.1: a horizontal bar in good bond lies in a member under 60 cm deep within 30 cm of its bottom, or in a deeper one 30 cm or more under its top. */
export const goodBond = (h: number, depthFromTop: number): boolean => (h < 0.6 ? h - depthFromTop <= 0.3 + 1e-9 : depthFromTop >= 0.3 - 1e-9);

/** M1d,min = Nd·(0.015 + 0.03·h) (11.3.3.4.3, 2014), as an eccentricity, m. */
export const minEccentricity = (h: number): number => 0.015 + 0.03 * h;
