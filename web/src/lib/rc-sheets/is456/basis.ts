import type { Materials } from '../types';
import { ACI_BENDS } from '../bars';
import type { BendRules } from '../shape';
import { withCriterion } from '../criteria';

export const GAMMA_C = 1.5;
export const GAMMA_S = 1.15;
export const ES = 2e5;
export const EPS_CU = 0.0035;
export const EPS_C0 = 0.002;
/** 38.1 note: the parabolic-rectangular block over a depth xu is 0.36·fck·xu with its centre 0.42·xu deep; the rectangle 0.84·xu deep carries both. */
export const BLOCK_DEPTH = 0.84;
export const BLOCK_STRESS = 0.36 / BLOCK_DEPTH;

/** IS 2502's mandrels and hooks are not read here: ACI 318-19 §25.3's, as a Stabileo criterion. */
export const IS456_BENDS: BendRules = { ...ACI_BENDS, clause: withCriterion('ACI 318-19 §25.3') };

export interface Is456Mat {
  fck: number; fy: number;
  /** 0.67·fck/γc (38.1(c)). */
  fcd: number;
  /** 0.87·fy (38.1(e)). */
  fyd: number;
  /** Ec = 5000·√fck (6.2.3.1) and fcr = 0.7·√fck (6.2.2), MPa. */
  ec: number; fcr: number;
  /** Bars with a definite yield point (Fig. 23B), the mild steel of 250 MPa; otherwise the cold-worked curve of Fig. 23A. */
  mild: boolean;
  /** The least strain of the tension steel at failure, fyd/Es + 0.002 (38.1(f)). */
  epsLimit: number;
  /** Fig. 23A's points as strains and stresses, MPa. */
  curve: { eps: number[]; sigma: number[] };
}

export function is456Mat(m: Materials): Is456Mat {
  const fck = m.fc, fy = m.fy, fyd = fy / GAMMA_S;
  const curve = { eps: COLD_WORKED.map(([k, i]) => k * fyd / ES + i), sigma: COLD_WORKED.map(([k]) => k) };
  return { fck, fy, fcd: 0.67 * fck / GAMMA_C, fyd, ec: 5000 * Math.sqrt(fck), fcr: 0.7 * Math.sqrt(fck), mild: fy <= 250 + 1e-9, epsLimit: fyd / ES + 0.002, curve };
}

/** Fig. 23A: past 0.8·fyd the strain is the elastic one plus these inelastic offsets. */
const COLD_WORKED: ReadonlyArray<readonly [number, number]> = [[0.8, 0], [0.85, 0.0001], [0.9, 0.0003], [0.95, 0.0007], [0.975, 0.001], [1, 0.002]];

/** Design stress of the reinforcement at a strain, MPa, compression positive (Fig. 23 with γm = 1.15). */
export function steelStress(t: Is456Mat, eps: number): number {
  const e = Math.abs(eps), s = Math.sign(eps);
  if (t.mild) return s * Math.min(t.fyd, ES * e);
  if (ES * e <= 0.8 * t.fyd) return s * ES * e;
  const { eps: ep, sigma: k } = t.curve;
  for (let i = 1; i < ep.length; i++) {
    const e1 = ep[i]!;
    if (e <= e1) { const e0 = ep[i - 1]!, k0 = k[i - 1]!; return s * t.fyd * (k0 + (k[i]! - k0) * (e - e0) / (e1 - e0)); }
  }
  return s * t.fyd;
}

/** Stress of the concrete at a compressive strain (Fig. 21 with 0.67/γc), MPa. */
export function concreteStress(t: Is456Mat, eps: number): number {
  if (eps <= 0) return 0;
  if (eps >= EPS_C0) return t.fcd;
  const r = eps / EPS_C0;
  return t.fcd * (2 * r - r * r);
}

/** Fig. 4's kt by its usual closed form, 1/(0.225 + 0.00322·fs − 0.625·log10(1/pt)) ≤ 2, with fs = 0.58·fy·As,req/As,prov and pt in %. */
export function ktOf(fy: number, asReq: number, asProv: number, ptPct: number): { kt: number; fs: number } {
  const fs = 0.58 * fy * Math.min(1, asReq / Math.max(asProv, 1e-12));
  const den = 0.225 + 0.00322 * fs - 0.625 * Math.log10(1 / ptPct);
  return { kt: den > 0.5 ? Math.min(2, 1 / den) : 2, fs };
}

/** xu,max/d at the strain of 38.1(f). */
export const xuMaxRatio = (t: Is456Mat): number => EPS_CU / (EPS_CU + t.epsLimit);

/** Least tension steel of a beam, As/(b·d) = 0.85/fy (26.5.1.1(a)). */
export const rhoMinBeam = (t: Is456Mat): number => 0.85 / t.fy;

const GRADES = [15, 20, 25, 30, 35, 40] as const;
const PT = [0.15, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3] as const;
/** Table 19, τc in MPa by 100·As/(b·d) (rows) and grade M15 … M40 and above (columns). */
const TABLE_19: readonly (readonly number[])[] = [
  [0.28, 0.28, 0.29, 0.29, 0.29, 0.30],
  [0.35, 0.36, 0.36, 0.37, 0.37, 0.38],
  [0.46, 0.48, 0.49, 0.50, 0.50, 0.51],
  [0.54, 0.56, 0.57, 0.59, 0.59, 0.60],
  [0.60, 0.62, 0.64, 0.66, 0.67, 0.68],
  [0.64, 0.67, 0.70, 0.71, 0.73, 0.74],
  [0.68, 0.72, 0.74, 0.76, 0.78, 0.79],
  [0.71, 0.75, 0.78, 0.80, 0.82, 0.84],
  [0.71, 0.79, 0.82, 0.84, 0.86, 0.88],
  [0.71, 0.81, 0.85, 0.88, 0.90, 0.92],
  [0.71, 0.82, 0.88, 0.91, 0.93, 0.95],
  [0.71, 0.82, 0.90, 0.94, 0.96, 0.98],
  [0.71, 0.82, 0.92, 0.96, 0.99, 1.01],
];
/** Table 20, τc,max in MPa by grade. */
const TABLE_20 = [2.5, 2.8, 3.1, 3.5, 3.7, 4.0] as const;

/** The column of the grade at or below fck: a grade between two of the table's reads as the weaker. */
const gradeIndex = (fck: number): number => {
  let i = 0;
  for (let k = 0; k < GRADES.length; k++) if (fck >= GRADES[k]! - 1e-9) i = k;
  return i;
};

/** τc of Table 19, MPa, interpolated in the steel ratio `pt` (percent), the ratio held to 0.15 … 3.00. */
export function tauC(fck: number, pt: number): number {
  const g = gradeIndex(fck);
  const p = Math.min(3, Math.max(0.15, pt));
  for (let i = 1; i < PT.length; i++) {
    if (p <= PT[i]! + 1e-12) {
      const a = TABLE_19[i - 1]![g]!, b = TABLE_19[i]![g]!;
      return a + (b - a) * (p - PT[i - 1]!) / (PT[i]! - PT[i - 1]!);
    }
  }
  return TABLE_19[TABLE_19.length - 1]![g]!;
}

export const tauCMax = (fck: number): number => TABLE_20[gradeIndex(fck)]!;

/** 40.2.2: τc of a member under axial compression Pu (kN) on a gross area Ag (m²) times 1 + 3·Pu/(Ag·fck) ≤ 1.5; the clause gives no factor for tension, which takes 1. */
export const axialFactor = (pu: number, ag: number, fck: number): number =>
  pu > 0 ? Math.min(1.5, 1 + 3 * pu / (ag * 1000 * fck)) : 1;

/** 40.2.1.1: k of a solid slab by its overall depth h, m. */
export function slabK(h: number): number {
  const mm = h * 1000;
  if (mm >= 300 - 1e-9) return 1;
  if (mm <= 150 + 1e-9) return 1.3;
  const rows: ReadonlyArray<readonly [number, number]> = [[300, 1], [275, 1.05], [250, 1.1], [225, 1.15], [200, 1.2], [175, 1.25], [150, 1.3]];
  for (let i = 1; i < rows.length; i++) {
    const [d0, k0] = rows[i - 1]!, [d1, k1] = rows[i]!;
    if (mm >= d1 - 1e-9) return k0 + (k1 - k0) * (d0 - mm) / (d0 - d1);
  }
  return 1.3;
}

/** 26.2.1.1: τbd of plain bars in tension by grade, MPa (Table 5 asks M20 or more of reinforced concrete, so weaker concrete reads as M20). */
function tauBdPlain(fck: number): number {
  if (fck >= 40 - 1e-9) return 1.9;
  if (fck >= 35 - 1e-9) return 1.7;
  if (fck >= 30 - 1e-9) return 1.5;
  if (fck >= 25 - 1e-9) return 1.4;
  return 1.2;
}

/** τbd for the bar: deformed bars (fy above the 250 MPa mild steel) 60 % more, compression 25 % more. */
export const tauBd = (t: Is456Mat, compression = false): number => tauBdPlain(t.fck) * (t.mild ? 1 : 1.6) * (compression ? 1.25 : 1);

/** Ld = Ø·σs/(4·τbd) at σs = 0.87·fy (26.2.1), m. */
export const ldOf = (t: Is456Mat, dia: number, compression = false): number => (dia / 1000) * t.fyd / (4 * tauBd(t, compression));

/**
 * The lap of 26.2.5.1: in flexural tension max(Ld; 30·Ø), never under 15·Ø or 200 mm of straight
 * length; ×1.4 for a top bar as cast, ×1.4 for a corner bar, ×2 for both, where the cover is under
 * 2·Ø (every bar of a sheet's corner stands at the cover); in compression max(Ld,c; 24·Ø).
 */
export function lapOf(t: Is456Mat, dia: number, tension: boolean, o: { top?: boolean; cover?: number } = {}): number {
  const phi = dia / 1000;
  if (!tension) return Math.max(ldOf(t, dia, true), 24 * phi);
  const base = Math.max(ldOf(t, dia), 30 * phi, 15 * phi, 0.2);
  const thin = o.cover !== undefined && o.cover < 2 * phi - 1e-9;
  return base * (thin ? (o.top ? 2 : 1.4) : 1);
}

/** 25.4: emin = ℓ/500 + D/30 ≥ 20 mm, m. */
export const minEccentricity = (l: number, depth: number): number => Math.max(l / 500 + depth / 30, 0.02);
